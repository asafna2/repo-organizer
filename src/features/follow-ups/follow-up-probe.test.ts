import { describe, expect, it } from 'vitest';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { FOLLOW_UP_PROBE_TABLES, reposWithLiveFollowUp } from './follow-up-probe';

const testDb = setupTestDb();
const DELETED = '2026-11-02T10:00:00.000Z';

async function seed(): Promise<void> {
  await testDb().followUps.bulkPut([
    followUpFixture(1),
    followUpFixture(2, { status: 'done', nextFireAt: null }),
    followUpFixture(3, { nextFireAt: null, reason: null, deletedAt: DELETED }),
    followUpFixture(4, {
      snoozedUntil: '2026-11-09T07:00:00.000Z',
      nextFireAt: '2026-11-09T07:00:00.000Z',
    }),
  ]);
}

describe('follow-up-probe (PRD 3.5 cleanup, wired into the user data probe at merge time)', () => {
  it('finds the repositories with an open follow-up; done and deleted ones do not count', async () => {
    await seed();

    expect([...(await reposWithLiveFollowUp(testDb(), [1, 2, 3, 4, 5]))].toSorted()).toEqual([
      1, 4,
    ]);
    expect((await reposWithLiveFollowUp(testDb(), [])).size).toBe(0);
  });

  it('runs inside a transaction over the tables it names', async () => {
    await seed();
    const tables = FOLLOW_UP_PROBE_TABLES.map((name) => testDb().table(name));

    const found = await testDb().transaction('r', tables, () =>
      reposWithLiveFollowUp(testDb(), [1, 2]),
    );

    expect([...found]).toEqual([1]);
    expect(FOLLOW_UP_PROBE_TABLES).toEqual(['followUps']);
  });
});
