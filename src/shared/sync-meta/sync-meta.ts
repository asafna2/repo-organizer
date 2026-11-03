// SyncMeta for the stores of user data (PRD 3.3): who wrote a record and when, and tombstones.
// A store asks for a WriteMeta before it opens its transaction (the device id is read from the
// `meta` table, which the store's transaction does not cover), then stamps each record with it.
import type { Table } from 'dexie';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime, SyncMeta } from '@/shared/db/types';
import { systemClock, type Clock } from '@/shared/time/clock';
import { loadDeviceId } from './device-id';
import { createStamper } from './stamp';

export interface WriteMeta {
  readonly deviceId: string;
  /** A stamp that keeps increasing, after `previous` (the stored `updatedAt` being replaced). */
  readonly stamp: (previous?: IsoDateTime | null) => IsoDateTime;
}

export interface SyncMetaSource {
  /** The device id (read once) and the shared stamper, for the writes of one operation. */
  readonly forWrite: () => Promise<WriteMeta>;
}

export interface SyncMetaOptions {
  readonly clock?: Clock;
  /** Makes the device id when the database has none yet. */
  readonly newId?: () => string;
}

export function createSyncMetaSource(
  db: RepoOrganizerDb,
  options: SyncMetaOptions = {},
): SyncMetaSource {
  const stamper = createStamper(options.clock ?? systemClock);
  let deviceId: Promise<string> | null = null;
  return {
    forWrite: async () => {
      deviceId ??= loadDeviceId(db, options.newId);
      return { deviceId: await deviceId, stamp: stamper.next };
    },
  };
}

/** Runs `run` with a WriteMeta in one read-write transaction over `tables` (scaffold). */
export function stampedTransaction<T>(
  db: RepoOrganizerDb,
  source: SyncMetaSource,
  tables: readonly Table[],
  run: (meta: WriteMeta) => Promise<T>,
): Promise<T> {
  return db.transaction('rw', [...tables], async () => run(await source.forWrite()));
}

/** The sync meta source of this context's database (scaffold). */
export function getSyncMeta(): SyncMetaSource {
  return createSyncMetaSource(getDb());
}

/** Whether the record is live, not a tombstone. */
export function isLive(record: Pick<SyncMeta, 'deletedAt'>): boolean {
  return record.deletedAt === null;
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
