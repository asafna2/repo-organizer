import { describe, expect, it } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import {
  graphqlHandler,
  graphqlJson,
  graphqlLog,
} from '../../../tests/msw/handlers/github-graphql';
import {
  fakeItems,
  listsDeniedHandler,
  listsGraphHandler,
  type FakeList,
} from '../../../tests/msw/handlers/github-lists';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { TEST_DEVICE, USER_NOW_ISO, testStoreDeps } from '../../../tests/support/user-data';
import { createGraphQLClient } from '@/features/github-api/graphql-client';
import { buildFolderTree } from '@/features/folders/folder-tree';
import { createLogger } from '@/shared/logger';
import { importLists } from './import-lists';

const testDb = setupTestDb();

const READING: FakeList = {
  id: 'UL_1',
  name: 'Reading',
  description: 'To read',
  items: fakeItems(2, 101),
};
const TOOLS: FakeList = {
  id: 'UL_2',
  name: 'Tools',
  items: [...fakeItems(1, 103), { nodeId: 'R_no_id', repoId: null, fullName: 'example-org/x' }],
};
const RESEARCH: FakeList = { id: 'UL_3', name: 'מחקר', items: [] };
const LISTS: readonly FakeList[] = [READING, TOOLS, RESEARCH];

function deps(prefix = 'imported') {
  const store = testStoreDeps(testDb(), prefix);
  return {
    db: testDb(),
    client: createGraphQLClient({ token: TEST_TOKEN, baseUrl: TEST_API, clock: store.clock }),
    clock: store.clock,
    meta: store.meta,
    newId: store.newId,
    logger: createLogger({ dev: false }),
  };
}

async function topLevel() {
  return buildFolderTree(await testDb().folders.toArray()).roots.map((node) => node.folder);
}

describe('import-lists: Lists become top-level folders (FR-14, T4.10)', () => {
  it('creates a folder per list with its repositories, keeps a snapshot and sends queries only', async () => {
    const log = graphqlLog();
    server.use(listsGraphHandler(LISTS, { onRequest: log.onRequest }));

    expect(await importLists(deps())).toEqual({
      success: true,
      data: {
        status: 'imported',
        lists: 3,
        foldersCreated: 3,
        foldersReused: 0,
        itemsAdded: 3,
        itemsSkipped: 1,
        requests: 1,
      },
    });
    const folders = await topLevel();
    expect(folders.map((folder) => [folder.name, folder.description, folder.githubList])).toEqual([
      ['Reading', 'To read', null],
      ['Tools', null, null],
      ['מחקר', null, null],
    ]);
    expect(folders[0]).toMatchObject({ updatedAt: USER_NOW_ISO, deviceId: TEST_DEVICE });
    const items = await testDb().folderItems.toArray();
    expect(items.map((item) => item.repoId).toSorted()).toEqual([101, 102, 103]);
    expect(await testDb().listsSnapshot.get('UL_2')).toEqual({
      listId: 'UL_2',
      name: 'Tools',
      description: null,
      isPrivate: true,
      items: [
        { nodeId: 'R_example_103', repoId: 103 },
        { nodeId: 'R_no_id', repoId: null },
      ],
      fetchedAt: USER_NOW_ISO,
      folderId: folders[1]?.id,
    });
    expect(log.bodies().every((body) => !/mutation/iu.test(body.query))).toBe(true);
  });

  it('reuses a live top-level folder of the same name and keeps its description', async () => {
    await testDb().folders.bulkPut([
      folderFixture('mine', { name: 'reading', description: 'Mine' }),
      folderFixture('parent', { name: 'Parent', position: 4096 }),
      folderFixture('nested', { name: 'Tools', parentId: 'parent' }),
    ]);
    server.use(listsGraphHandler(LISTS));

    const result = await importLists(deps());

    expect(result).toMatchObject({ data: { foldersCreated: 2, foldersReused: 1 } });
    expect((await topLevel()).map((folder) => folder.name)).toEqual([
      'reading',
      'Parent',
      'Tools',
      'מחקר',
    ]);
    expect(await testDb().folders.get('mine')).toMatchObject({ description: 'Mine' });
    const mine = await testDb().folderItems.where('folderId').equals('mine').toArray();
    expect(mine.map((item) => item.repoId)).toEqual([101, 102]);
  });

  it('is idempotent: a second run adds nothing to the user data', async () => {
    server.use(listsGraphHandler(LISTS));
    await importLists(deps());
    const folders = await testDb().folders.toArray();
    const items = await testDb().folderItems.toArray();

    const again = await importLists(deps());

    expect(again).toMatchObject({
      data: { status: 'imported', foldersCreated: 0, foldersReused: 3, itemsAdded: 0 },
    });
    expect(await testDb().folders.toArray()).toEqual(folders);
    expect(await testDb().folderItems.toArray()).toEqual(items);
  });
});

// Phase 4 review M4: the action stays in the sidebar, so a later run must never revert what the
// user did since the last one. A list keeps the id of its folder in the snapshot and finds it
// again by that id; only items new since the last import are added; a membership the user ended
// since is not brought back; and a folder the user deleted since is not made again.
const LATER_STAMP = '2026-11-03T12:00:00.000Z';

async function folderNamed(name: string) {
  const folder = (await topLevel()).find((each) => each.name === name);
  if (folder === undefined) {
    throw new Error(`No top-level folder named ${name}.`);
  }
  return folder;
}

async function importTwice(edit: () => Promise<void>, second: readonly FakeList[]) {
  server.use(listsGraphHandler(LISTS));
  await importLists(deps());
  await edit();
  server.use(listsGraphHandler(second));
  return importLists(deps('again'));
}

async function repoIdsIn(folderId: string): Promise<readonly number[]> {
  const items = await testDb().folderItems.where('folderId').equals(folderId).toArray();
  return items
    .filter((item) => item.deletedAt === null)
    .map((item) => item.repoId)
    .toSorted((a, b) => a - b);
}

describe('import-lists: a later run keeps what the user changed (review M4)', () => {
  it('finds a renamed folder by its list and adds only the new items to it', async () => {
    const result = await importTwice(async () => {
      const reading = await folderNamed('Reading');
      await testDb().folders.put({ ...reading, name: 'Books' });
    }, [
      { ...READING, items: fakeItems(3, 101) },
      TOOLS,
      RESEARCH,
      { id: 'UL_4', name: 'Later', items: fakeItems(1, 201) },
    ]);

    expect(result).toMatchObject({
      data: { lists: 4, foldersCreated: 1, foldersReused: 3, itemsAdded: 2 },
    });
    expect((await topLevel()).map((folder) => folder.name)).toEqual([
      'Books',
      'Tools',
      'מחקר',
      'Later',
    ]);
    expect(await repoIdsIn((await folderNamed('Books')).id)).toEqual([101, 102, 103]);
  });

  it('does not bring back a repository removed from the folder after the last import', async () => {
    const result = await importTwice(async () => {
      const reading = await folderNamed('Reading');
      const item = await testDb().folderItems.get([reading.id, 101]);
      if (item !== undefined) {
        await testDb().folderItems.put({
          ...item,
          ...{ updatedAt: LATER_STAMP, deletedAt: LATER_STAMP },
        });
      }
    }, LISTS);

    expect(result).toMatchObject({ data: { foldersReused: 3, itemsAdded: 0 } });
    expect(await repoIdsIn((await folderNamed('Reading')).id)).toEqual([102]);
  });

  it('does not make a folder deleted after the last import again, nor fill it', async () => {
    const tools = { ...TOOLS, items: fakeItems(2, 103) };
    const result = await importTwice(async () => {
      const folder = await folderNamed('Tools');
      await testDb().folders.put({ ...folder, updatedAt: LATER_STAMP, deletedAt: LATER_STAMP });
    }, [READING, tools, RESEARCH]);

    expect(result).toMatchObject({ data: { foldersCreated: 0, itemsAdded: 0, itemsSkipped: 2 } });
    expect((await topLevel()).map((folder) => folder.name)).toEqual(['Reading', 'מחקר']);
    const added = await testDb().folderItems.where('repoId').equals(104).count();
    expect(added).toBe(0);
  });

  // Review L10: a token that sees no lists may answer with none and no error; that must not wipe
  // the snapshot of an earlier import, and it is not reported as an import.
  it('keeps the snapshot when a later read finds no lists, and reports zero lists', async () => {
    const result = await importTwice(() => Promise.resolve(), []);

    expect(result).toMatchObject({
      data: { status: 'imported', lists: 0, foldersCreated: 0, foldersReused: 0, itemsAdded: 0 },
    });
    expect(await testDb().listsSnapshot.count()).toBe(3);
  });
});

describe('import-lists: names that cannot be folder names', () => {
  it('skips a list whose name is only invisible marks, counting its items as skipped', async () => {
    server.use(listsGraphHandler([{ id: 'UL_9', name: '‏', items: fakeItems(2, 900) }]));

    expect(await importLists(deps())).toMatchObject({
      data: { status: 'imported', lists: 1, foldersCreated: 0, itemsAdded: 0, itemsSkipped: 2 },
    });
    expect(await testDb().folders.count()).toBe(0);
    expect(await testDb().listsSnapshot.count()).toBe(1);
  });
});

describe('import-lists: when it cannot run', () => {
  it('skips without writing when the token cannot read Lists (Gate G1 interim default)', async () => {
    server.use(listsDeniedHandler());

    expect(await importLists(deps())).toEqual({
      success: true,
      data: { status: 'skipped', reason: 'no-access', messageKey: 'errors.lists.noAccess' },
    });
    expect(await testDb().folders.count()).toBe(0);
    expect(await testDb().listsSnapshot.count()).toBe(0);
  });

  it('writes nothing when the read fails', async () => {
    server.use(graphqlHandler(() => graphqlJson({ message: 'boom' }, 502)));

    expect(await importLists(deps())).toMatchObject({ success: false, error: { code: 'http' } });
    expect(await testDb().folders.count()).toBe(0);
    expect(await testDb().folderItems.count()).toBe(0);
  });

  it('reports a database failure as a storage error', async () => {
    server.use(listsGraphHandler(LISTS));
    const context = deps();
    await context.meta.forWrite();
    testDb().close();

    expect(await importLists(context)).toMatchObject({
      success: false,
      error: { code: 'storage', messageKey: 'errors.userData.storage' },
    });
  });
});
