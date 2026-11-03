import { describe, expect, it } from 'vitest';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { FOLDER_PROBE_TABLES, reposInLiveFolders } from './folder-probe';

const testDb = setupTestDb();
const DELETED = { deletedAt: '2026-11-02T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z' };

async function seed(): Promise<void> {
  await testDb().folders.bulkPut([folderFixture('live'), folderFixture('gone', DELETED)]);
  await testDb().folderItems.bulkPut([
    folderItemFixture('live', 1),
    folderItemFixture('live', 2, DELETED),
    folderItemFixture('gone', 3),
    folderItemFixture('live', 4),
    folderItemFixture('gone', 4),
  ]);
}

describe('folder-probe (PRD 3.5 cleanup, wired into the user data probe at merge time)', () => {
  it('finds the repositories with a live membership in a live folder', async () => {
    await seed();

    expect([...(await reposInLiveFolders(testDb(), [1, 2, 3, 4, 5]))].toSorted()).toEqual([1, 4]);
    expect((await reposInLiveFolders(testDb(), [])).size).toBe(0);
  });

  it('runs inside a transaction over the tables it names', async () => {
    await seed();
    const tables = FOLDER_PROBE_TABLES.map((name) => testDb().table(name));

    const found = await testDb().transaction('r', tables, () =>
      reposInLiveFolders(testDb(), [1, 3]),
    );

    expect([...found]).toEqual([1]);
    expect(FOLDER_PROBE_TABLES).toEqual(['folderItems', 'folders']);
  });
});
