import { describe, expect, it } from 'vitest';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { seedUserData } from '../../../tests/support/user-data';
import { FOLDER_PROBE_TABLES } from '@/features/folders/folder-probe';
import { FOLLOW_UP_PROBE_TABLES } from '@/features/follow-ups/follow-up-probe';
import { createSavedProbe, createUserDataProbe, userDataTables } from './user-data-probe';

const testDb = setupTestDb();
const DELETED = { deletedAt: '2026-11-02T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z' };
const ENDED = { snoozedUntil: null, nextFireAt: null } as const;

/** 9 with an open follow-up; 10 with a done one; 11 with a deleted one. */
async function seedFollowUps(): Promise<void> {
  await testDb().followUps.bulkPut([
    followUpFixture(9),
    followUpFixture(10, { ...ENDED, status: 'done' }),
    followUpFixture(11, { ...ENDED, ...DELETED, reason: null }),
  ]);
}

/** 6 in a live folder; 7 only by an ended membership; 8 only in a deleted folder. */
async function seedFolders(): Promise<void> {
  await testDb().folders.bulkPut([folderFixture('live'), folderFixture('deleted', DELETED)]);
  await testDb().folderItems.bulkPut([
    folderItemFixture('live', 6),
    folderItemFixture('live', 7, DELETED),
    folderItemFixture('deleted', 8),
  ]);
}

describe('createUserDataProbe', () => {
  it('finds the repositories with a live tag, note, link or saved state', async () => {
    await seedUserData(testDb());

    const withData = await createUserDataProbe(testDb())([1, 2, 3, 4, 5, 6, 7]);

    expect([...withData].toSorted()).toEqual([1, 2, 3, 4]);
  });

  it('answers only for the ids it is asked about', async () => {
    await seedUserData(testDb());

    expect([...(await createUserDataProbe(testDb())([2, 5]))]).toEqual([2]);
    expect((await createUserDataProbe(testDb())([])).size).toBe(0);
  });

  it('finds a repository with a live membership in a live folder, and only that (T4.05)', async () => {
    await seedFolders();

    expect([...(await createUserDataProbe(testDb())([6, 7, 8]))]).toEqual([6]);
  });

  it('finds a repository with an open follow-up, not a done or deleted one (T5.05)', async () => {
    await seedFollowUps();

    expect([...(await createUserDataProbe(testDb())([9, 10, 11]))]).toEqual([9]);
  });

  it('reads only the tables userDataTables names, the folder and follow-up tables included', async () => {
    await seedUserData(testDb());
    await seedFolders();
    await seedFollowUps();
    const tables = userDataTables(testDb());

    const withData = await testDb().transaction('r', tables, () =>
      createUserDataProbe(testDb())([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    );

    expect([...withData].toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 6, 9]);
    expect(tables.map((table) => table.name)).toEqual(
      expect.arrayContaining([...FOLDER_PROBE_TABLES, ...FOLLOW_UP_PROBE_TABLES]),
    );
  });
});

describe('createSavedProbe', () => {
  it('finds the repositories that are saved now, not the ones saved before', async () => {
    await seedUserData(testDb());

    expect([...(await createSavedProbe(testDb())([1, 4, 5]))]).toEqual([4]);
    expect((await createSavedProbe(testDb())([])).size).toBe(0);
  });
});
