import type { RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime, SyncMeta } from '@/shared/db/types';
import type { Clock } from '@/shared/time/clock';

export interface WriteMeta {
  readonly deviceId: string;
  readonly stamp: (previous?: IsoDateTime | null) => IsoDateTime;
}

export interface SyncMetaSource {
  readonly forWrite: () => Promise<WriteMeta>;
}

export interface SyncMetaOptions {
  readonly clock?: Clock;
  readonly newId?: () => string;
}

export function createSyncMetaSource(
  db: RepoOrganizerDb,
  options: SyncMetaOptions = {},
): SyncMetaSource {
  throw new Error(`not implemented: ${typeof db} ${typeof options}`);
}

export function isLive(record: Pick<SyncMeta, 'deletedAt'>): boolean {
  throw new Error(`not implemented: ${typeof record}`);
}

export function liveMeta(meta: WriteMeta, previous?: SyncMeta | null): SyncMeta {
  throw new Error(`not implemented: ${typeof meta} ${typeof previous}`);
}

export function tombstoneMeta(meta: WriteMeta, previous: SyncMeta): SyncMeta {
  throw new Error(`not implemented: ${typeof meta} ${typeof previous}`);
}
