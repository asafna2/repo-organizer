// What the Phase 3 user data stores share (tags, notes, links, saved repositories): their
// dependencies and one guard around every write. Each write runs in one read-write transaction
// over every table (review M4): the WriteMeta (device id and stamper) is read in it and the
// device's stamp high-water mark advanced in it (sync-meta.ts), and the store's own transaction
// joins it. The store validates each record with Zod before it puts it (PRD 3.4), and a thrown
// database or validation error becomes a typed result. Logs carry the operation name only, never
// names, URLs or note text.
import { ZodError } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, type Result } from '@/shared/result';
import {
  createSyncMetaSource,
  getSyncMeta,
  stampedTransaction,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import { getDb, type RepoOrganizerDb } from './db';

export interface UserStoreDeps {
  /**
   * Device id and stamps. The context's one source (`getSyncMeta()`) for the shared database by
   * default; a source of its own for another database (tests).
   */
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
    meta: deps.meta ?? (db === getDb() ? getSyncMeta() : createSyncMetaSource(db)),
    newId: deps.newId ?? (() => crypto.randomUUID()),
    log: deps.logger ?? sharedLogger,
  };
}

/**
 * Runs one write operation with a fresh WriteMeta, in one transaction that also advances the
 * stamp high-water mark (stampedTransaction); a throw becomes a storage or invalid error.
 */
export async function guardedWrite<T, E>(
  ctx: UserStoreContext,
  operation: string,
  run: (meta: WriteMeta) => Promise<Result<T, E>>,
): Promise<Result<T, E | UserStoreError>> {
  try {
    return await stampedTransaction(ctx.db, ctx.meta, ctx.db.tables, run);
  } catch (thrown) {
    const invalid = thrown instanceof ZodError;
    ctx.log.warn('A user data write failed.', {
      operation,
      reason: invalid ? 'invalid' : 'storage',
    });
    return err(invalid ? INVALID_ERROR : STORAGE_ERROR);
  }
}
