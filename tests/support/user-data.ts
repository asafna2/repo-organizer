import { createSyncMetaSource, type SyncMetaSource } from '../../src/shared/sync-meta/sync-meta';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { manualClock, type ManualClock } from '../../src/shared/time/clock';

// Shared helpers for the tests of the Phase 3 user data stores (tags, notes, links, saved).

export const USER_NOW = Date.parse('2026-11-03T10:00:00.000Z');
export const USER_NOW_ISO = new Date(USER_NOW).toISOString();
export const TEST_DEVICE = 'device-test';

/** The ISO stamp `offsetMs` after USER_NOW. */
export function stampAt(offsetMs: number): string {
  return new Date(USER_NOW + offsetMs).toISOString();
}

/** Ids `prefix-1`, `prefix-2`, ... in order. */
export function idSequence(prefix: string): () => string {
  let made = 0;
  return () => {
    made += 1;
    return `${prefix}-${String(made)}`;
  };
}

export interface TestStoreDeps {
  readonly clock: ManualClock;
  readonly meta: SyncMetaSource;
  readonly newId: () => string;
}

/** A manual clock at USER_NOW, the test device id and ids `id-1`, `id-2`, ... */
export function testStoreDeps(db: RepoOrganizerDb, prefix = 'id'): TestStoreDeps {
  const clock = manualClock(USER_NOW);
  return {
    clock,
    meta: createSyncMetaSource(db, { clock, newId: () => TEST_DEVICE }),
    newId: idSequence(prefix),
  };
}
