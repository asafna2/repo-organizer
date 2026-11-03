import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SyncKey, SyncState } from '@/shared/db/types';
import type { Logger } from '@/shared/logger';

export interface SyncStateStore {
  readonly load: (key: SyncKey) => Promise<SyncState>;
  readonly loadMany: (keys: readonly SyncKey[]) => Promise<readonly SyncState[]>;
  readonly save: (state: SyncState) => Promise<SyncState>;
}

export function createSyncStateStore(db: RepoOrganizerDb, log?: Logger): SyncStateStore {
  throw new Error(`not implemented: ${typeof db} ${typeof log}`);
}
