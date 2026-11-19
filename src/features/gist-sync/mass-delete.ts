// The deletion guard of Gist sync (decision 4 of the fix round; security review M5, code review M6,
// re-review N2, N3, N9). A gist full of tombstones, or of records this device cannot store (a
// hostile writer, a broken device, a newer build), would end this device's data in one sync. So the
// guard is computed from the final local write plan, inside the write transaction: every live
// local record the run would end (put as a tombstone) or hard-delete, in every entity. When one
// entity would lose more than MASS_DELETE_MIN of its live records and more than MASS_DELETE_SHARE
// of them, the run stops before writing anything, the sync stays on, and the state shows the full
// counts. The user's confirmation names that exact plan (`token`: the pulled write and the counts),
// so a later run with another plan, or with more deletions, stops again with new numbers.
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { SyncMeta } from '@/shared/db/types';
import { stableStringify } from './lww';
import type { LocalPlan } from './local-plan';
import { KEY_OF, SYNC_COLLECTIONS, type SyncCollection } from './sync-data';

export const MASS_DELETE_MIN = 50;
export const MASS_DELETE_SHARE = 0.3;

export type DeletionCounts = Readonly<Partial<Record<SyncCollection, number>>>;

export interface MassDeletion {
  /** Live local records the run would end or delete, by entity (only entities with any). */
  readonly counts: DeletionCounts;
  /** Binds a confirmation to this plan: the pulled write id and the counts. */
  readonly token: string;
}

type AnyRecord = SyncMeta & Readonly<Record<string, unknown>>;

/** How many live local records the plan ends or deletes, and how many are live, by entity. */
export function deletionCounts(current: UserDataSnapshot, plan: LocalPlan) {
  return SYNC_COLLECTIONS.map((collection) => {
    const keyOf = KEY_OF[collection];
    const live = (current[collection] as unknown as readonly AnyRecord[]).filter(
      (record) => record.deletedAt === null,
    );
    const liveKeys: ReadonlySet<string> = new Set(live.map(keyOf));
    const ended = plan.puts[collection].filter(
      (r) => r.deletedAt !== null && liveKeys.has(keyOf(r)),
    );
    const deleted = plan.deletes[collection].filter((r) => r.deletedAt === null);
    return { collection, gone: ended.length + deleted.length, live: live.length };
  });
}

/** The guard's finding for this plan, or null when no entity passes the limits. */
export function findMassDeletion(
  current: UserDataSnapshot,
  plan: LocalPlan,
  pulledWriteId: string,
): MassDeletion | null {
  const all = deletionCounts(current, plan);
  const tripped = all.some(
    ({ gone, live }) => gone > MASS_DELETE_MIN && gone > live * MASS_DELETE_SHARE,
  );
  if (!tripped) {
    return null;
  }
  const counts = Object.fromEntries(
    all.filter(({ gone }) => gone > 0).map(({ collection, gone }) => [collection, gone]),
  ) as DeletionCounts;
  return { counts, token: `${pulledWriteId}:${stableStringify(counts)}` };
}

/** Thrown inside the write transaction to stop it before anything is written. */
export class MassDeletionStop extends Error {
  constructor(readonly found: MassDeletion) {
    super('The run would end too many local records.');
  }
}
