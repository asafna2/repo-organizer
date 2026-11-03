// SyncMeta for the stores of user data (PRD 3.3): who wrote a record and when, and tombstones.
// Stamps are monotonic per device (review M4): every write reads the device's high-water mark
// (`meta.lastStamp`) and advances it in its own transaction (`stampedTransaction`), so two
// contexts (the dashboard and the background) and a restarted worker always stamp after every
// stamp this device gave, even after the clock steps back. One source serves each context
// (`getSyncMeta`, like `getDb`). The device id is read once and kept only once it loaded (review
// L8: a failed load is tried again on the next write).
import type { Table } from 'dexie';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { metaEntrySchema } from '@/shared/db/schema';
import type { IsoDateTime, SyncMeta } from '@/shared/db/types';
import type { Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';
import { loadDeviceId } from './device-id';
import { createStamper, isValidStamp, skewOf } from './stamp';

export interface WriteMeta {
  readonly deviceId: string;
  /** A stamp that keeps increasing, after `previous` (the stored `updatedAt` being replaced). */
  readonly stamp: (previous?: IsoDateTime | null) => IsoDateTime;
}

export interface SyncMetaSource {
  /**
   * The device id (read once), and the stamper after the device's high-water mark, read now: call
   * it inside the write transaction (stampedTransaction) so the mark cannot change in between.
   */
  readonly forWrite: () => Promise<WriteMeta>;
  /**
   * Advances the stored high-water mark to the last stamp given, unless it is already later. Call
   * it in the transaction that writes the stamped records, which must cover `meta`.
   */
  readonly remember: () => Promise<void>;
}

export interface SyncMetaOptions {
  readonly clock?: Clock;
  /** Makes the device id when the database has none yet. */
  readonly newId?: () => string;
  /** Where a large clock skew is reported (stamp.ts). */
  readonly logger?: Logger;
}

async function readLastStamp(db: RepoOrganizerDb): Promise<IsoDateTime | null> {
  const stored = metaEntrySchema.safeParse(await db.meta.get('lastStamp'));
  return stored.success && stored.data.key === 'lastStamp' && isValidStamp(stored.data.value)
    ? stored.data.value
    : null;
}

/** Whether `last` should replace the stored mark: it is later, or the stored one was ignored. */
function shouldStore(last: IsoDateTime, stored: IsoDateTime | null, now: number): boolean {
  return stored === null || Date.parse(last) > Date.parse(stored) || skewOf(now, [stored]) > 0;
}

export function createSyncMetaSource(
  db: RepoOrganizerDb,
  options: SyncMetaOptions = {},
): SyncMetaSource {
  const clock = options.clock ?? systemClock;
  const stamper = createStamper(clock, null, options.logger);
  let deviceId: string | null = null;
  return {
    forWrite: async () => {
      deviceId ??= await loadDeviceId(db, options.newId);
      stamper.observe(await readLastStamp(db));
      return { deviceId, stamp: stamper.next };
    },
    remember: async () => {
      const last = stamper.last();
      // A stored mark far ahead of the clock was ignored by the stamper (stamp.ts): replace it.
      if (last !== null && shouldStore(last, await readLastStamp(db), clock.now())) {
        await db.meta.put({ key: 'lastStamp', value: last });
      }
    },
  };
}

/**
 * Runs `run` in one read-write transaction over `tables` and `meta`: the WriteMeta is read in it
 * and the high-water mark advanced in it, so a stamp is never given without being remembered,
 * and a failed write rolls the mark back with its records.
 */
export function stampedTransaction<T>(
  db: RepoOrganizerDb,
  source: SyncMetaSource,
  tables: readonly Table[],
  run: (meta: WriteMeta) => Promise<T>,
): Promise<T> {
  const scope = [...new Set([...tables, db.meta])];
  return db.transaction('rw', scope, async () => {
    const result = await run(await source.forWrite());
    await source.remember();
    return result;
  });
}

let shared: SyncMetaSource | null = null;

/** The one sync meta source of this extension context, on `getDb()`. */
export function getSyncMeta(): SyncMetaSource {
  shared ??= createSyncMetaSource(getDb());
  return shared;
}

/** Whether the record is live, not a tombstone. */
export function isLive(record: Pick<SyncMeta, 'deletedAt'>): boolean {
  return record.deletedAt === null;
}

/**
 * Last-write-wins order of two versions (PRD 3.7): negative when `a` is older than `b`. The later
 * `updatedAt` wins, compared as instants, and on a tie the higher device id.
 */
export function compareSyncMeta(
  a: Pick<SyncMeta, 'updatedAt' | 'deviceId'>,
  b: Pick<SyncMeta, 'updatedAt' | 'deviceId'>,
): number {
  const time = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
  if (time !== 0) {
    return Math.sign(time);
  }
  return a.deviceId < b.deviceId ? -1 : a.deviceId > b.deviceId ? 1 : 0;
}

/** The meta of a live write: a new record, an update or the revival of a tombstone. */
export function liveMeta(meta: WriteMeta, previous?: SyncMeta | null): SyncMeta {
  return { updatedAt: meta.stamp(previous?.updatedAt), deletedAt: null, deviceId: meta.deviceId };
}

/** The meta of a deletion: the record becomes a tombstone, deleted at its new stamp. */
export function tombstoneMeta(meta: WriteMeta, previous: SyncMeta): SyncMeta {
  const updatedAt = meta.stamp(previous.updatedAt);
  return { updatedAt, deletedAt: updatedAt, deviceId: meta.deviceId };
}
