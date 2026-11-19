// T8.08 (PRD 3.7): tombstones of the sync data are dropped after TOMBSTONE_TTL_MS (90 days), and
// only when every device the devices map knows has synced after the deletion: then no device can
// still hold the live version and bring the record back. Without a known device nothing is
// dropped. A device not seen for DEVICE_HORIZON_MS (180 days: a reinstall, a cleared profile)
// leaves the map first (code review M2), so it cannot hold the cleanup back for ever; if it ever
// comes back it is a new device, and the sync then skips the cleanup until it is known again
// (gist-run.ts). Pure; the merge runs it before its rules (merge.ts `collectAt`), and the sync
// deletes the dropped keys on this device too (local-plan.ts).
import { SYNC_COLLECTIONS, type DeviceSeen, type SyncData } from './sync-data';

export const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60_000;
export const DEVICE_HORIZON_MS = 180 * 24 * 60 * 60_000;

/** The devices seen within the horizon. */
export function liveDevices(
  devices: Readonly<Record<string, DeviceSeen>>,
  now: number,
): Readonly<Record<string, DeviceSeen>> {
  return Object.fromEntries(
    Object.entries(devices).filter(
      ([, seen]) => Date.parse(seen.lastSyncedAt) >= now - DEVICE_HORIZON_MS,
    ),
  );
}

/** The time before which every known device has synced; null when no device is known. */
function allSyncedBefore(devices: Readonly<Record<string, DeviceSeen>>): number | null {
  const marks = Object.values(devices).map((seen) => Date.parse(seen.lastSyncedAt));
  return marks.length === 0 ? null : Math.min(...marks);
}

export function collectTombstones(data: SyncData, now: number): SyncData {
  const devices = liveDevices(data.devices, now);
  const synced = allSyncedBefore(devices);
  if (synced === null) {
    return { ...data, devices };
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
  return { ...data, ...kept, devices };
}
