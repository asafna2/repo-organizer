import { describe, expect, it, vi } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import { createLinkStore } from '@/features/links/link-store';
import type { Folder } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import { createFolderItemStore } from './folder-item-store';
import { FOLDER_NAME_MAX } from './folder-name';
import { FOLDER_DESCRIPTION_MAX } from './folder-schema';
import { createFolderStore, type FolderError } from './folder-store';
import { MAX_FOLDER_DEPTH, buildFolderTree } from './folder-tree';

const testDb = setupTestDb();

function stores() {
  const deps = testStoreDeps(testDb(), 'folder');
  return {
    ...deps,
    folders: createFolderStore(testDb(), deps),
    items: createFolderItemStore(testDb(), deps),
    links: createLinkStore(testDb(), deps),
  };
}

function made(result: Result<Folder, FolderError>): Folder {
  if (!result.success) {
    throw new Error(`expected a folder, got ${result.error.code}`);
  }
  return result.data;
}

async function childNames(parentId: string | null): Promise<readonly string[]> {
  const tree = buildFolderTree(await testDb().folders.toArray());
  const nodes = parentId === null ? tree.roots : (tree.byId.get(parentId)?.children ?? []);
  return nodes.map((node) => node.folder.name);
}

describe('folder-store: create (T4.03, T4.14)', () => {
  it('creates a top-level folder with a clean name, SyncMeta and a position at the end', async () => {
    const { folders } = stores();

    const first = made(await folders.create({ name: '  Research  ', description: '  Papers ' }));
    const second = made(await folders.create({ name: 'Tools', description: '  ' }));

    expect(first).toEqual({
      id: 'folder-1',
      parentId: null,
      name: 'Research',
      description: 'Papers',
      position: 1024,
      githubList: null,
      updatedAt: USER_NOW_ISO,
      deletedAt: null,
      deviceId: TEST_DEVICE,
    });
    expect(second).toMatchObject({ position: 2048, description: null });
    expect(await folders.list()).toEqual([first, second]);
    expect(await folders.findById(first.id)).toEqual(first);
  });

  it('creates subfolders down to level 4, and refuses level 5', async () => {
    const { folders } = stores();
    let parentId: string | null = null;
    for (let level = 1; level <= MAX_FOLDER_DEPTH; level += 1) {
      parentId = made(await folders.create({ name: `Level ${String(level)}`, parentId })).id;
    }

    expect(await folders.create({ name: 'Level 5', parentId })).toEqual({
      success: false,
      error: { code: 'too-deep', max: 4, messageKey: 'errors.folders.tooDeep' },
    });
  });

  it('refuses a sibling name in any spelling, and allows it under another parent', async () => {
    const { folders } = stores();
    const research = made(await folders.create({ name: 'Research' }));
    const tools = made(await folders.create({ name: 'Tools' }));
    const docs = made(await folders.create({ name: 'Docs', parentId: research.id }));

    expect(await folders.create({ name: ' research ' })).toEqual({
      success: false,
      error: {
        code: 'duplicate-name',
        existing: research,
        messageKey: 'errors.folders.duplicateName',
      },
    });
    expect(await folders.create({ name: 'DOCS', parentId: research.id })).toMatchObject({
      error: { code: 'duplicate-name', existing: docs },
    });
    expect((await folders.create({ name: 'docs', parentId: tools.id })).success).toBe(true);
  });

  it('refuses a bad name, a long description and a parent that is missing or deleted', async () => {
    const { folders } = stores();
    const gone = made(await folders.create({ name: 'Gone' }));
    await folders.remove(gone.id);

    expect(await folders.create({ name: ' ' })).toMatchObject({
      error: { code: 'invalid-name', issue: 'empty', messageKey: 'errors.folders.empty' },
    });
    expect(await folders.create({ name: 'x'.repeat(FOLDER_NAME_MAX + 1) })).toMatchObject({
      error: { code: 'invalid-name', issue: 'too-long', max: FOLDER_NAME_MAX },
    });
    expect(
      await folders.create({ name: 'Ok', description: 'd'.repeat(FOLDER_DESCRIPTION_MAX + 1) }),
    ).toMatchObject({
      error: { code: 'description-too-long', max: FOLDER_DESCRIPTION_MAX },
    });
    expect(await folders.create({ name: 'Child', parentId: gone.id })).toMatchObject({
      error: { code: 'parent-not-found', messageKey: 'errors.folders.parentNotFound' },
    });
    expect(await folders.create({ name: 'Child', parentId: 'missing' })).toMatchObject({
      error: { code: 'parent-not-found' },
    });
  });
});

describe('folder-store: rename and describe', () => {
  it('renames a folder, also when only the case changes, and refuses a sibling name', async () => {
    const { folders, clock } = stores();
    const research = made(await folders.create({ name: 'research' }));
    const tools = made(await folders.create({ name: 'Tools' }));
    clock.advance(1000);

    expect(made(await folders.rename(research.id, 'Research'))).toMatchObject({
      name: 'Research',
      updatedAt: stampAt(1000),
    });
    expect(await folders.rename(research.id, 'tools')).toMatchObject({
      error: { code: 'duplicate-name', existing: tools },
    });
    expect(await folders.rename(research.id, '')).toMatchObject({
      error: { code: 'invalid-name' },
    });
  });

  it('sets and clears the description', async () => {
    const { folders } = stores();
    const folder = made(await folders.create({ name: 'Research' }));

    // Code review L3: as typed, spaces too.
    expect(made(await folders.setDescription(folder.id, ' מאמרים ')).description).toBe(' מאמרים ');
    expect(made(await folders.setDescription(folder.id, null)).description).toBeNull();
    expect(
      await folders.setDescription(folder.id, 'd'.repeat(FOLDER_DESCRIPTION_MAX + 1)),
    ).toMatchObject({
      error: { code: 'description-too-long' },
    });
  });

  // Code review L3: the folder note is kept as typed, like a repository's note, so a rename
  // later never writes back a trimmed copy over what the person sees in the editor.
  it('keeps the note as typed, through a rename, and checks the length of the raw text', async () => {
    const { folders } = stores();
    const folder = made(await folders.create({ name: 'Research' }));

    expect(made(await folders.setDescription(folder.id, 'Para\n')).description).toBe('Para\n');
    expect(made(await folders.rename(folder.id, 'Papers')).description).toBe('Para\n');
    expect(made(await folders.setDescription(folder.id, '  \n ')).description).toBeNull();
    expect(
      await folders.setDescription(folder.id, `${'d'.repeat(FOLDER_DESCRIPTION_MAX)} `),
    ).toMatchObject({ error: { code: 'description-too-long' } });
  });

  it('answers not-found for an unknown or deleted folder', async () => {
    const { folders } = stores();
    const folder = made(await folders.create({ name: 'Old' }));
    await folders.remove(folder.id);
    const notFound = { success: false, error: { code: 'not-found' } };

    expect(await folders.rename(folder.id, 'New')).toMatchObject(notFound);
    expect(await folders.setDescription('missing', null)).toMatchObject(notFound);
    expect(await folders.move('missing', null)).toMatchObject(notFound);
    expect(await folders.remove(folder.id)).toMatchObject(notFound);
    expect(await folders.findById(folder.id)).toBeNull();
  });
});

describe('folder-store: move (T4.14, T4.17)', () => {
  async function seedTree() {
    const context = stores();
    const { folders } = context;
    const a = made(await folders.create({ name: 'A' }));
    const b = made(await folders.create({ name: 'B' }));
    const c = made(await folders.create({ name: 'C' }));
    const a1 = made(await folders.create({ name: 'A1', parentId: a.id }));
    return { ...context, a, b, c, a1 };
  }

  it('moves a folder with its subtree under another folder, at the end', async () => {
    const { folders, a, b, a1 } = await seedTree();
    made(await folders.create({ name: 'B1', parentId: b.id }));

    expect(made(await folders.move(a.id, b.id))).toMatchObject({ parentId: b.id, position: 2048 });
    expect(await childNames(b.id)).toEqual(['B1', 'A']);
    expect(await childNames(a.id)).toEqual(['A1']);
    expect((await folders.findById(a1.id))?.parentId).toBe(a.id);
  });

  it('moves a folder to the top level, and to a chosen place among its new siblings', async () => {
    const { folders, a, a1 } = await seedTree();

    expect(made(await folders.move(a1.id, null, 1))).toMatchObject({ parentId: null });
    expect(await childNames(null)).toEqual(['A', 'A1', 'B', 'C']);
    expect(await childNames(a.id)).toEqual([]);
  });

  it('reorders siblings by writing the moved folder only', async () => {
    const { folders, clock, c } = await seedTree();
    const before = await folders.findAll();
    clock.advance(1000);

    expect(made(await folders.move(c.id, null, 0))).toMatchObject({ position: 0 });
    expect(await childNames(null)).toEqual(['C', 'A', 'B']);
    const changed = (await folders.findAll()).filter(
      (folder) => !before.some((old) => old.updatedAt === folder.updatedAt),
    );
    expect(changed.map((folder) => folder.id)).toEqual([c.id]);
  });

  it('renumbers the siblings when there is no room between the neighbours', async () => {
    const { folders, a, b, c } = await seedTree();
    await testDb().folders.put({ ...b, position: a.position + 1e-7 });

    made(await folders.move(c.id, null, 1));

    expect(await childNames(null)).toEqual(['A', 'C', 'B']);
    const positions = (await folders.list()).filter((folder) => folder.parentId === null);
    expect(positions.map((folder) => folder.position)).toEqual([1024, 2048, 3072]);
  });

  it('refuses a move into itself, a descendant, a missing parent, too deep or onto a name', async () => {
    const { folders, a, b, a1 } = await seedTree();
    const deep = made(await folders.create({ name: 'A2', parentId: a1.id }));
    const deeper = made(await folders.create({ name: 'A3', parentId: deep.id }));
    made(await folders.create({ name: 'a1', parentId: b.id }));

    expect(await folders.move(a.id, deeper.id)).toMatchObject({
      error: { code: 'into-itself', messageKey: 'errors.folders.intoItself' },
    });
    expect(await folders.move(a.id, a.id)).toMatchObject({ error: { code: 'into-itself' } });
    expect(await folders.move(b.id, deeper.id)).toMatchObject({
      error: { code: 'too-deep', max: 4 },
    });
    expect(await folders.move(b.id, 'missing')).toMatchObject({
      error: { code: 'parent-not-found' },
    });
    expect(await folders.move(a1.id, b.id)).toMatchObject({ error: { code: 'duplicate-name' } });
  });
});

describe('folder-store: remove (D42, T4.13)', () => {
  it('deletes a folder and lifts its direct subfolders, with their subtrees, into its place', async () => {
    const { folders } = stores();
    const a = made(await folders.create({ name: 'A' }));
    const b = made(await folders.create({ name: 'B' }));
    const x = made(await folders.create({ name: 'X', parentId: a.id }));
    const y = made(await folders.create({ name: 'Y', parentId: a.id }));
    const x1 = made(await folders.create({ name: 'X1', parentId: x.id }));

    const removal = await folders.remove(a.id);

    expect(removal).toMatchObject({ success: true, data: { removed: { id: a.id }, items: 0 } });
    const removedAt = removal.success ? removal.data.removed.deletedAt : null;
    expect(removedAt).toMatch(/^2026-11-03T10:00:00\.\d{3}Z$/u);
    expect(removal.success && removal.data.lifted.map((folder) => folder.id)).toEqual([x.id, y.id]);
    expect(await childNames(null)).toEqual(['X', 'Y', 'B']);
    expect((await folders.findById(x1.id))?.parentId).toBe(x.id);
    expect((await folders.findById(b.id))?.position).toBe(b.position);
    expect(await folders.findById(a.id)).toBeNull();
    expect(
      (await folders.findAll()).find((folder) => folder.id === a.id)?.deletedAt,
    ).not.toBeNull();
  });

  it('gives a lifted subfolder " (2)" when its new siblings have its name', async () => {
    const { folders } = stores();
    const parent = made(await folders.create({ name: 'Parent' }));
    made(await folders.create({ name: 'Docs' }));
    made(await folders.create({ name: 'docs', parentId: parent.id }));

    await folders.remove(parent.id);

    expect(await childNames(null)).toEqual(['docs (2)', 'Docs']);
  });

  it('ends the memberships and links of the folder only; repositories and subfolder data stay', async () => {
    const { folders, items, links } = stores();
    const parent = made(await folders.create({ name: 'Parent' }));
    const child = made(await folders.create({ name: 'Child', parentId: parent.id }));
    await items.addMany(parent.id, [1, 2]);
    await items.add(child.id, 3);
    await links.add({ folderId: parent.id }, { url: 'example.com/parent' });
    await links.add({ folderId: child.id }, { url: 'example.com/child' });
    await links.add({ repoId: 1 }, { url: 'example.com/repo' });

    const removal = await folders.remove(parent.id);

    expect(removal).toMatchObject({ success: true, data: { items: 2, links: 1 } });
    expect(await items.listLive()).toMatchObject([{ folderId: child.id, repoId: 3 }]);
    expect((await items.findAll()).filter((item) => item.deletedAt !== null)).toHaveLength(2);
    expect(await links.listByOwner({ folderId: parent.id })).toEqual([]);
    expect(await links.listByOwner({ folderId: child.id })).toHaveLength(1);
    expect(await links.listByOwner({ repoId: 1 })).toHaveLength(1);
  });

  it('reports a database failure as a storage error and changes nothing', async () => {
    const { folders } = stores();
    const folder = made(await folders.create({ name: 'Kept' }));
    vi.spyOn(testDb(), 'transaction').mockRejectedValue(new Error('disk'));
    const quiet = createFolderStore(testDb(), { logger: createLogger({ dev: false }) });

    expect(await quiet.remove(folder.id)).toEqual({
      success: false,
      error: { code: 'storage', messageKey: 'errors.userData.storage' },
    });
    vi.restoreAllMocks();
    expect(await folders.findById(folder.id)).toEqual(folder);
  });
});

// Phase 4 review L9: two pages (two stores, as in two tabs) writing at once. Every write checks
// the tree inside one rw transaction, and IndexedDB runs those one after the other, so of two
// folders named X and x at the same moment exactly one is made, and the other is refused.
describe('folder-store: two pages at once', () => {
  it('makes one of two siblings with one name created at the same moment', async () => {
    const first = createFolderStore(testDb(), testStoreDeps(testDb(), 'tab-a'));
    const second = createFolderStore(testDb(), testStoreDeps(testDb(), 'tab-b'));

    const results = await Promise.all([first.create({ name: 'X' }), second.create({ name: 'x' })]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(results.find((result) => !result.success)).toMatchObject({
      error: { code: 'duplicate-name' },
    });
    expect((await childNames(null)).map((name) => name.toLowerCase())).toEqual(['x']);
  });
});
