import { describe, expect, it, vi } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import { createLogger } from '@/shared/logger';
import { createFolderItemStore } from './folder-item-store';

const testDb = setupTestDb();
const DELETED = { deletedAt: '2026-11-02T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z' };

async function setup() {
  await testDb().folders.bulkPut([
    folderFixture('research'),
    folderFixture('tools'),
    folderFixture('deleted', DELETED),
  ]);
  const deps = testStoreDeps(testDb(), 'item');
  return { ...deps, items: createFolderItemStore(testDb(), deps) };
}

const pairs = (records: readonly { folderId: string; repoId: number }[]) =>
  records.map((record) => [record.folderId, record.repoId]);

describe('folder-item-store: add (T4.04)', () => {
  it('puts a repository in a folder with SyncMeta', async () => {
    const { items } = await setup();

    expect(await items.add('research', 1001)).toEqual({
      success: true,
      data: {
        folderId: 'research',
        repoId: 1001,
        updatedAt: USER_NOW_ISO,
        deletedAt: null,
        deviceId: TEST_DEVICE,
      },
    });
    expect(pairs(await items.listByFolder('research'))).toEqual([['research', 1001]]);
  });

  it('is idempotent: adding again changes nothing', async () => {
    const { items, clock } = await setup();
    const first = await items.add('research', 1001);
    clock.advance(1000);

    expect(await items.add('research', 1001)).toEqual(first);
    expect(await items.findAll()).toHaveLength(1);
  });

  it('lets one repository be in several folders', async () => {
    const { items } = await setup();
    await items.add('research', 1001);
    await items.add('tools', 1001);

    expect(pairs(await items.listByRepo(1001))).toEqual([
      ['research', 1001],
      ['tools', 1001],
    ]);
  });

  it('refuses a folder that does not exist or was deleted, and writes nothing', async () => {
    const { items } = await setup();
    const refused = {
      success: false,
      error: { code: 'folder-not-found', messageKey: 'errors.folders.notFound' },
    };

    expect(await items.add('missing', 1001)).toEqual(refused);
    expect(await items.add('deleted', 1001)).toEqual(refused);
    expect(await items.addMany('deleted', [1, 2])).toEqual(refused);
    expect(await items.findAll()).toEqual([]);
  });

  it('adds many repositories at once, skipping the ones already there', async () => {
    const { items } = await setup();
    await items.add('research', 2);

    const added = await items.addMany('research', [1, 2, 3, 3]);

    expect(added.success && pairs(added.data)).toEqual([
      ['research', 1],
      ['research', 3],
    ]);
    expect(pairs(await items.listByFolder('research'))).toEqual([
      ['research', 1],
      ['research', 2],
      ['research', 3],
    ]);
  });
});

describe('folder-item-store: remove and setFolders', () => {
  it('takes a repository out of a folder as a tombstone, and puts it back later', async () => {
    const { items, clock } = await setup();
    await items.add('research', 1001);
    clock.advance(1000);

    expect(await items.remove('research', 1001)).toEqual({ success: true, data: undefined });
    expect(await items.listByFolder('research')).toEqual([]);
    expect(await items.findAll()).toMatchObject([{ deletedAt: stampAt(1000) }]);
    expect(await items.remove('research', 1001)).toEqual({ success: true, data: undefined });

    clock.advance(1000);
    expect(await items.add('research', 1001)).toMatchObject({
      success: true,
      data: { deletedAt: null, updatedAt: stampAt(2000) },
    });
  });

  it('makes exactly the given folders the folders of a repository', async () => {
    const { items } = await setup();
    await items.add('research', 1001);

    const result = await items.setFolders(1001, ['tools']);

    expect(result.success && pairs(result.data)).toEqual([['tools', 1001]]);
    expect(pairs(await items.listLive())).toEqual([['tools', 1001]]);
    expect(await items.findAll()).toHaveLength(2);
  });

  it('refuses setFolders with a missing folder and changes nothing', async () => {
    const { items } = await setup();
    await items.add('research', 1001);

    expect(await items.setFolders(1001, ['tools', 'deleted'])).toMatchObject({
      success: false,
      error: { code: 'folder-not-found' },
    });
    expect(pairs(await items.listLive())).toEqual([['research', 1001]]);
  });

  it('reports a database failure as a storage error', async () => {
    const { items } = await setup();
    vi.spyOn(testDb(), 'transaction').mockRejectedValue(new Error('disk'));
    const quiet = createFolderItemStore(testDb(), { logger: createLogger({ dev: false }) });

    expect(await quiet.add('research', 1)).toEqual({
      success: false,
      error: { code: 'storage', messageKey: 'errors.userData.storage' },
    });
    expect(await items.remove('research', 1)).toMatchObject({ error: { code: 'storage' } });
  });
});
