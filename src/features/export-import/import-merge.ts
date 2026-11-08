// Last write wins for an import in merge mode (PRD 3.7, T3.12), the rule Gist sync uses later:
// per record key, the version with the later `updatedAt` wins, and on a tie the higher
// `deviceId`. Times are compared as instants, since files may write them with another
// precision. Imported records keep their stamps: a merge never makes a record newer than it is;
// only the records a merge rule changes (import-tags.ts, import-links.ts) get a stamp of this
// device. Tags are matched by id first and by name only for ids this device does not have
// (review M1): `unifyTags` in import-tags.ts gives that mapping.
import type { SyncMeta } from '@/shared/db/types';

export interface MergeCounts {
  readonly added: number;
  readonly updated: number;
  readonly unchanged: number;
}

/** What a merge does to one collection, as the preview shows it. */
export interface CollectionCounts extends MergeCounts {
  /** Local records the merge removes. */
  readonly removed: number;
}

export interface KeyedMerge<T> extends MergeCounts {
  /** The incoming records to put: new keys, and records newer than the local ones. */
  readonly writes: readonly T[];
}

type Outcome = keyof MergeCounts;

/** Negative when `a` is older than `b`, positive when newer, 0 for the same version. */
export function compareMeta(a: SyncMeta, b: SyncMeta): number {
  const time = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
  if (time !== 0) {
    return Math.sign(time);
  }
  return a.deviceId < b.deviceId ? -1 : a.deviceId > b.deviceId ? 1 : 0;
}

/** The newest record of each key, in the order the keys first appear. */
export function newestByKey<T extends SyncMeta>(
  records: readonly T[],
  keyOf: (record: T) => string,
): readonly T[] {
  const newest = new Map(records.toSorted(compareMeta).map((record) => [keyOf(record), record]));
  return [...new Set(records.map(keyOf))].flatMap((key) => {
    const record = newest.get(key);
    return record === undefined ? [] : [record];
  });
}

export function mergeByKey<T extends SyncMeta>(
  local: readonly T[],
  incoming: readonly T[],
  keyOf: (record: T) => string,
): KeyedMerge<T> {
  const localByKey = new Map(local.map((record) => [keyOf(record), record]));
  const decided = newestByKey(incoming, keyOf).map((record) => {
    const current = localByKey.get(keyOf(record));
    const outcome: Outcome =
      current === undefined ? 'added' : compareMeta(record, current) > 0 ? 'updated' : 'unchanged';
    return { record, outcome };
  });
  const count = (outcome: Outcome) => decided.filter((entry) => entry.outcome === outcome).length;
  return {
    writes: decided.flatMap((entry) => (entry.outcome === 'unchanged' ? [] : [entry.record])),
    added: count('added'),
    updated: count('updated'),
    unchanged: count('unchanged'),
  };
}

/**
 * The counts of a planned write: puts over keys this device has are updates, others additions;
 * the file's records whose key gets no put (or that were dropped, a null key) change nothing.
 */
export function countPlan(
  localKeys: ReadonlySet<string>,
  putKeys: readonly string[],
  incomingKeys: readonly (string | null)[],
  removed: number,
): CollectionCounts {
  const puts: ReadonlySet<string> = new Set(putKeys);
  const updated = [...puts].filter((key) => localKeys.has(key)).length;
  return {
    added: puts.size - updated,
    updated,
    unchanged: incomingKeys.filter((key) => key === null || !puts.has(key)).length,
    removed,
  };
}
