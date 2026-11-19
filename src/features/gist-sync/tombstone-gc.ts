// T8.08 (PRD 3.7): tombstones of the sync data are dropped after TOMBSTONE_TTL_MS (90 days), and
// only when every device the devices map knows has synced after the deletion: then no device can
// still hold the live version and bring the record back. Without a known device nothing is
// dropped. Pure; the merge runs it before its rules (merge.ts `collectAt`), so a tagging left
// without its tag, or a membership left without its folder, is handled the same way as any other,
// and the sync deletes the dropped keys on this device too (local-plan.ts).
import { SYNC_COLLECTIONS, type SyncData } from './sync-data';

export const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60_000;

/** The time before which every known device has synced; null when no device is known. */
function allSyncedBefore(data: SyncData): number | null {
  const marks = Object.values(data.devices).map((seen) => Date.parse(seen.lastSyncedAt));
  return marks.length === 0 ? null : Math.min(...marks);
}

export function collectTombstones(data: SyncData, now: number): SyncData {
  const synced = allSyncedBefore(data);
  if (synced === null) {
    return data;
  }
  const limit = Math.min(synced, now - TOMBSTONE_TTL_MS);
  const keep = (record: { readonly deletedAt: string | null }) =>
    record.deletedAt === null || Date.parse(record.deletedAt) >= limit;
  const kept = Object.fromEntries(
    SYNC_COLLECTIONS.map((collection) => [
      collection,
      (data[collection] as readonly { readonly deletedAt: string | null }[]).filter(keep),
    ]),
  );
  return { ...data, ...kept };
}
