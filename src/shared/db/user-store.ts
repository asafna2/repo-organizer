import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { SyncMetaSource, WriteMeta } from '@/shared/sync-meta/sync-meta';
import type { RepoOrganizerDb } from './db';

export interface UserStoreDeps {
  readonly meta?: SyncMetaSource;
  readonly newId?: () => string;
  readonly logger?: Logger;
}

export interface UserStoreContext {
  readonly db: RepoOrganizerDb;
  readonly meta: SyncMetaSource;
  readonly newId: () => string;
  readonly log: Logger;
}

export interface UserStoreError {
  readonly code: 'storage' | 'invalid';
  readonly messageKey: MessageKey;
}

export function userStoreContext(db: RepoOrganizerDb, deps: UserStoreDeps = {}): UserStoreContext {
  throw new Error(`not implemented: ${typeof db} ${typeof deps}`);
}

export function guardedWrite<T, E>(
  ctx: UserStoreContext,
  operation: string,
  run: (meta: WriteMeta) => Promise<Result<T, E>>,
): Promise<Result<T, E | UserStoreError>> {
  return Promise.reject(new Error(`not implemented: ${typeof ctx} ${operation} ${typeof run}`));
}
