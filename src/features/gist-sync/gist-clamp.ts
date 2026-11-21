// Stamps from the future in the sync data (security review M1 of the fix round; PRD 3.7). A record
// whose `updatedAt` lies far ahead would win last-write-wins against every later edit, and the
// stamper ignores known stamps more than MAX_STAMP_SKEW_MS ahead (stamp.ts), so local edits would
// lose forever. The import refuses such a file (export-file-stamps.ts); the sync cannot refuse one
// writer's record without blocking every device, so it clamps: any stamp field (`updatedAt`,
// `deletedAt`, `createdAt`, `savedAt`, `undoneAt`, a device's `lastSyncedAt`) more than a day after
// now becomes now. The record keeps its content; the next edit anywhere wins as it should. Both the
// gist's records and this device's are clamped before the merge, and the count is reported.
import { MAX_STAMP_SKEW_MS } from '@/shared/sync-meta/stamp';

const STAMP_FIELDS = [
  'updatedAt',
  'deletedAt',
  'createdAt',
  'savedAt',
  'undoneAt',
  'lastSyncedAt',
] as const;

/** Whether a stamp is more than a day after `now`. */
export function isFarFuture(stamp: string | null | undefined, now: number): boolean {
  return typeof stamp === 'string' && Date.parse(stamp) > now + MAX_STAMP_SKEW_MS;
}

/** The record with every stamp field past the limit set to now; the same object when none is. */
export function clampRecord<T extends object>(record: T, now: number): T {
  const fields = record as Readonly<Record<string, unknown>>;
  const late = STAMP_FIELDS.filter((field) => {
    const value = fields[field];
    return typeof value === 'string' && isFarFuture(value, now);
  });
  if (late.length === 0) {
    return record;
  }
  const at = new Date(now).toISOString();
  return { ...record, ...Object.fromEntries(late.map((field) => [field, at])) };
}

/** The records clamped, and how many changed. */
export function clampAll<T extends object>(
  records: readonly T[],
  now: number,
): { readonly records: readonly T[]; readonly clamped: number } {
  const out = records.map((record) => clampRecord(record, now));
  return { records: out, clamped: out.filter((record, index) => record !== records[index]).length };
}
