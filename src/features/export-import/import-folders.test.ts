import { describe, expect, it } from 'vitest';
import { exportFileFixture, folderFileFixture } from '../../../tests/fixtures/export-file';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  APP_VERSION,
  seedExportableData,
  successOf,
  userTables,
} from '../../../tests/support/export-import';
import { USER_NOW, idSequence } from '../../../tests/support/user-data';
import { fixedClock } from '@/shared/time/clock';
import { validateExportFile } from './export-file-schema';
import { exportUserData } from './export';
import { importUserData, undoImport } from './import';
import { previewImport } from './import-preview';

const testDb = setupTestDb();
const IMPORT_AT = new Date(USER_NOW + 3_600_000).toISOString();
const LOCAL_DEVICE = 'device-local';

function importOptions() {
  return {
    appVersion: APP_VERSION,
    clock: fixedClock(USER_NOW + 3_600_000),
    newId: idSequence('backup'),
  };
}

async function folderOf(id: string) {
  return testDb().folders.get(id);
}

describe('import: folders round trip (T4.09, T4.14)', () => {
  it('keeps the tree, the memberships and the folder links through export and import', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const file = await successOf(
      exportUserData(testDb(), { appVersion: APP_VERSION, clock: fixedClock(USER_NOW) }),
    );
    await testDb().delete();
    await testDb().open();

    await successOf(
      importUserData(testDb(), { file, sourceVersion: 2 }, 'replace', importOptions()),
    );

    const after = await userTables(testDb());
    expect(after.folders).toEqual(before.folders);
    expect(after.folderItems).toEqual(before.folderItems);
    expect(after.links).toEqual(before.links);
  });

  it('replaces the local folders with the file, and undo brings them back', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());

    const outcome = await successOf(
      importUserData(
        testDb(),
        { file: exportFileFixture(), sourceVersion: 2 },
        'replace',
        importOptions(),
      ),
    );

    expect(await testDb().folders.count()).toBe(0);
    expect(await testDb().folderItems.count()).toBe(0);
    await successOf(undoImport(testDb(), outcome.backupId));
    expect(await userTables(testDb())).toEqual(before);
  });
});

describe('import: folders in merge mode', () => {
  it('merges a file folder into the local folder of the same name and place, with its contents', async () => {
    await testDb().folders.put(folderFixture('local-research', { name: 'research' }));
    await testDb().folderItems.put(folderItemFixture('local-research', 300));
    const parsed = await successOf(validateExportFile(folderFileFixture()));

    await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    const live = (await testDb().folders.toArray()).filter((folder) => folder.deletedAt === null);
    expect(live.map((folder) => [folder.id, folder.parentId]).toSorted()).toEqual([
      ['folder-b', 'local-research'],
      ['local-research', null],
    ]);
    const items = await testDb().folderItems.where('folderId').equals('local-research').toArray();
    expect(items.map((item) => item.repoId).toSorted()).toEqual([102, 300]);
    const link = await testDb().links.get('link-f');
    expect(link?.folderId).toBe('local-research');
  });

  it('counts the folders and memberships it adds', async () => {
    const parsed = await successOf(validateExportFile(folderFileFixture()));

    const preview = await successOf(previewImport(testDb(), parsed, 'merge'));

    expect(preview.collections).toMatchObject({
      folders: { added: 3, updated: 0, unchanged: 0, removed: 0 },
      folderItems: { added: 3, updated: 0, unchanged: 0, removed: 0 },
    });
    expect(preview.treeRepairs).toBe(0);
  });

  it('repairs a cycle the merge makes, stamped as a change of this device', async () => {
    await testDb().meta.put({ key: 'deviceId', value: LOCAL_DEVICE });
    const older = { updatedAt: '2026-10-01T10:00:00.000Z' };
    await testDb().folders.bulkPut([
      folderFixture('x', older),
      folderFixture('y', { ...older, parentId: 'x', updatedAt: '2026-10-20T10:00:00.000Z' }),
    ]);
    const file = exportFileFixture({
      folders: [folderFixture('x', { parentId: 'y' }), folderFixture('y', older)],
    });
    const parsed = await successOf(validateExportFile(file));

    expect((await successOf(previewImport(testDb(), parsed, 'merge'))).treeRepairs).toBe(1);
    await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    expect(await folderOf('x')).toMatchObject({
      parentId: null,
      updatedAt: IMPORT_AT,
      deviceId: LOCAL_DEVICE,
    });
    expect(await folderOf('y')).toMatchObject({ parentId: 'x' });
  });

  // Phase 4 review M8: X "Work" is on both devices; here X was renamed "Old" and a new folder Y
  // took the name "Work". The file's X is this device's X (by id), never Y (by name).
  it('never merges a file folder this device has by id into another folder by name', async () => {
    const renamed = { name: 'Old', updatedAt: '2026-11-02T10:00:00.000Z' };
    await testDb().folders.bulkPut([
      folderFixture('x', renamed),
      folderFixture('y', { name: 'Work', position: 4096 }),
    ]);
    const file = exportFileFixture({
      folders: [folderFixture('x', { name: 'Work' })],
      folderItems: [folderItemFixture('x', 101)],
    });
    const parsed = await successOf(validateExportFile(file));

    await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    expect(await folderOf('x')).toMatchObject({ name: 'Old', deletedAt: null });
    expect(await folderOf('y')).toMatchObject({ name: 'Work', deletedAt: null });
    const items = await testDb().folderItems.toArray();
    expect(items.map((item) => [item.folderId, item.repoId])).toEqual([['x', 101]]);
  });

  it('lifts a file folder whose parent was deleted here later, renaming it on a clash', async () => {
    await testDb().meta.put({ key: 'deviceId', value: LOCAL_DEVICE });
    await testDb().folders.bulkPut([
      folderFixture('folder-a', {
        name: 'Research',
        updatedAt: '2026-11-02T10:00:00.000Z',
        deletedAt: '2026-11-02T10:00:00.000Z',
      }),
      folderFixture('papers-here', { name: 'Papers', position: 4096 }),
    ]);
    const parsed = await successOf(validateExportFile(folderFileFixture()));

    await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    expect(await folderOf('folder-a')).toMatchObject({ deletedAt: '2026-11-02T10:00:00.000Z' });
    expect(await folderOf('folder-b')).toMatchObject({
      parentId: null,
      name: 'Papers (2)',
      deviceId: LOCAL_DEVICE,
    });
  });
});
