import type { FollowUp } from '../../src/shared/db/types';

// Synthetic follow-up records for the follow-up, search and export tests.

export const FOLLOW_UP_STAMP = '2026-11-01T10:00:00.000Z';
export const FOLLOW_UP_META = { updatedAt: FOLLOW_UP_STAMP, deletedAt: null, deviceId: 'device-a' };

/** An open follow-up of `repoId`, due (and firing) on 2026-11-05 at 07:00 UTC. */
export function followUpFixture(repoId: number, overrides: Partial<FollowUp> = {}): FollowUp {
  return {
    repoId,
    dueAt: '2026-11-05T07:00:00.000Z',
    snoozedUntil: null,
    nextFireAt: '2026-11-05T07:00:00.000Z',
    reason: 'Check the release notes',
    status: 'open',
    lastNotifiedAt: null,
    ...FOLLOW_UP_META,
    ...overrides,
  };
}
