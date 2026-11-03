import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { seedUserData } from '../../../tests/support/user-data';
import { createSavedProbe, createUserDataProbe } from './user-data-probe';

const testDb = setupTestDb();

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
});

describe('createSavedProbe', () => {
  it('finds the repositories that are saved now, not the ones saved before', async () => {
    await seedUserData(testDb());

    expect([...(await createSavedProbe(testDb())([1, 4, 5]))]).toEqual([4]);
    expect((await createSavedProbe(testDb())([])).size).toBe(0);
  });
});
