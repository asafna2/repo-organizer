// Last write wins for Gist sync (PRD 3.7, R7): per record, the later `updatedAt` wins (compared as
// instants), then the higher `deviceId`. Two versions with the same stamp are the same write in
// real data; for a merge that is commutative on any input, a tie still has one answer: the
// tombstone, then the larger canonical JSON. A rule of the merge that changes a record without a
// clock (an ended link, a moved tagging, a repaired folder) gives it `updatedAt + 1 ms` (`bumped`),
// so the changed version wins over the one it came from on every device; the sync then stamps
// it as an ordinary change of the device that merged (gist-sync.ts).
import type { SyncMeta } from '@/shared/db/types';
import { compareSyncMeta } from '@/shared/sync-meta/sync-meta';

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, field]) => field !== undefined)
        .toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, field]) => [key, canonical(field)]),
    );
  }
  return value;
}

/** JSON with object keys in order, so equal records give equal text. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(canonical(value));
}

/** Whether two records hold the same fields and values. */
export function sameRecord(a: unknown, b: unknown): boolean {
  return a === b || stableStringify(a) === stableStringify(b);
}

/** How many fields of the record hold null: a version that leaves a value out carries less. */
function nullFields(record: object): number {
  return Object.values(record).filter((value) => value === null).length;
}

/**
 * The version that wins: the newer, then the tombstone, then the one with fewer nulls (code
 * review H2: a version a device sent without a value it could not see, such as a private name or
 * a notification mark, never beats the version that has it), then the larger canonical JSON.
 */
export function newerRecord<T extends SyncMeta>(a: T, b: T): T {
  const order = compareSyncMeta(a, b);
  if (order !== 0) {
    return order > 0 ? a : b;
  }
  if ((a.deletedAt === null) !== (b.deletedAt === null)) {
    return a.deletedAt === null ? b : a;
  }
  const nulls = nullFields(a) - nullFields(b);
  if (nulls !== 0) {
    return nulls < 0 ? a : b;
  }
  return stableStringify(a) >= stableStringify(b) ? a : b;
}

/** The winning version of every key of both sides. */
export function unionByKey<T extends SyncMeta>(
  a: readonly T[],
  b: readonly T[],
  keyOf: (record: T) => string,
): ReadonlyMap<string, T> {
  const groups = Map.groupBy([...a, ...b], keyOf);
  return new Map([...groups].map(([key, versions]) => [key, versions.reduce(newerRecord)]));
}

/** The record with its stamp moved on by 1 ms; a tombstone keeps `deletedAt` at the new stamp. */
export function bumped<T extends SyncMeta>(record: T, changes: Partial<T> = {}): T {
  const updatedAt = new Date(Date.parse(record.updatedAt) + 1).toISOString();
  const next = { ...record, ...changes, updatedAt };
  return next.deletedAt === null ? next : { ...next, deletedAt: updatedAt };
}

/** The record ended by a rule of the merge: a tombstone 1 ms after it. */
export function ended<T extends SyncMeta>(record: T): T {
  return bumped({ ...record, deletedAt: record.updatedAt });
}
