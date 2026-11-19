// The mass-deletion guard of Gist sync (fix round decision 4; security review M5, code review M6).
// A gist full of tombstones (a hostile writer, a broken device) would end this device's data in
// one sync. Before the local write, the merge result is compared with the live local records: when
// one entity would lose more than MASS_DELETE_MIN of them and more than MASS_DELETE_SHARE of its
// live records, the run stops before writing anything, the sync stays on, and the state asks the
// user to confirm in the dashboard; a confirmation lets exactly one run go ahead.
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { SyncMeta } from '@/shared/db/types';
import { KEY_OF, SYNC_COLLECTIONS, type SyncCollection, type SyncData } from './sync-data';

export const MASS_DELETE_MIN = 50;
export const MASS_DELETE_SHARE = 0.3;

export interface MassDeletion {
  readonly collection: SyncCollection;
  readonly count: number;
}

type AnyRecord = SyncMeta & Readonly<Record<string, unknown>>;

/** The first entity the merge would empty beyond the limits, or null. */
export function findMassDeletion(read: UserDataSnapshot, final: SyncData): MassDeletion | null {
  for (const collection of SYNC_COLLECTIONS) {
    const keyOf = KEY_OF[collection];
    const live = (read[collection] as unknown as readonly AnyRecord[]).filter(
      (record) => record.deletedAt === null,
    );
    const after = new Map(
      (final[collection] as unknown as readonly AnyRecord[]).map((r) => [keyOf(r), r]),
    );
    const ended = live.filter((record) => {
      const next = after.get(keyOf(record));
      return next === undefined || next.deletedAt !== null;
    }).length;
    if (ended > MASS_DELETE_MIN && ended > live.length * MASS_DELETE_SHARE) {
      return { collection, count: ended };
    }
  }
  return null;
}
