// What the Phase 3 user data stores share (tags, notes, links, saved repositories): their
// dependencies and one guard around every write. A store reads the WriteMeta (device id and
// stamper) before it opens its Dexie transaction, validates each record with Zod before it puts
// it (PRD 3.4), and turns a thrown database or validation error into a typed result. Logs carry
// the operation name only, never names, URLs or note text.
import { ZodError } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, type Result } from '@/shared/result';
import {
  createSyncMetaSource,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import type { RepoOrganizerDb } from './db';

export interface UserStoreDeps {
  /** Device id and stamps. Pass one source to every store of a context; one is made otherwise. */
  readonly meta?: SyncMetaSource;
  /** Ids of new records; `crypto.randomUUID()` by default (D30). */
  readonly newId?: () => string;
  readonly logger?: Logger;
}

export interface UserStoreContext {
  readonly db: RepoOrganizerDb;
  readonly meta: SyncMetaSource;
  readonly newId: () => string;
  readonly log: Logger;
}

/** The database refused the write (`storage`), or a record failed its schema (`invalid`). */
export interface UserStoreError {
  readonly code: 'storage' | 'invalid';
  readonly messageKey: MessageKey;
}

const STORAGE_ERROR: UserStoreError = { code: 'storage', messageKey: 'errors.userData.storage' };
const INVALID_ERROR: UserStoreError = { code: 'invalid', messageKey: 'errors.userData.invalid' };

export function userStoreContext(db: RepoOrganizerDb, deps: UserStoreDeps = {}): UserStoreContext {
  return {
    db,
    meta: deps.meta ?? createSyncMetaSource(db),
    newId: deps.newId ?? (() => crypto.randomUUID()),
    log: deps.logger ?? sharedLogger,
  };
}

/** Runs one write operation with a fresh WriteMeta; a throw becomes a storage or invalid error. */
export async function guardedWrite<T, E>(
  ctx: UserStoreContext,
  operation: string,
  run: (meta: WriteMeta) => Promise<Result<T, E>>,
): Promise<Result<T, E | UserStoreError>> {
  try {
    return await run(await ctx.meta.forWrite());
  } catch (thrown) {
    const invalid = thrown instanceof ZodError;
    ctx.log.warn('A user data write failed.', {
      operation,
      reason: invalid ? 'invalid' : 'storage',
    });
    return err(invalid ? INVALID_ERROR : STORAGE_ERROR);
  }
}
