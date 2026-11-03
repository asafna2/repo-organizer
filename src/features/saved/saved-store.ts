// Repositories saved in the extension without a star (FR-19, T3.23): a third corpus source. The
// saved state is user data, so it is a `savedRepos` record with SyncMeta and never a field of
// `Repo`: the GitHub sync, which writes only `repos`, cannot remove it, and reconcile does not
// mark a saved repository gone (corpus/reconcile.ts). Saving is idempotent, and a repository that
// is already starred or owned is not saved. A saved repository without a `repos` row is valid: its
// metadata arrives with the next refresh (PRD 3.7). `remove` ends the saved state with a
// tombstone, both when the user removes it and after a successful star (T3.25).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SavedRepo } from '@/shared/db/types';
import { savedRepoRecordSchema } from '@/shared/db/user-schema';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta } from '@/shared/sync-meta/sync-meta';

export interface SaveRepoInput {
  readonly repoId: number;
  readonly nodeId: string | null;
  /** `owner/name`, shown until the first metadata refresh. */
  readonly fullName: string;
  /** The owner-page import that saved it (P7). */
  readonly importBatchId?: string | null;
}

export type SavedError =
  { readonly code: 'already-sourced'; readonly messageKey: MessageKey } | UserStoreError;

export interface SavedStore {
  /** The live saved record of a repository, or null. */
  readonly get: (repoId: number) => Promise<SavedRepo | null>;
  readonly listLive: () => Promise<readonly SavedRepo[]>;
  /** Every record, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly SavedRepo[]>;
  /** Saves a repository that is neither starred nor owned; an existing save is returned as is. */
  readonly save: (input: SaveRepoInput) => Promise<Result<SavedRepo, SavedError>>;
  /** Ends the saved state (a tombstone); nothing happens when the repository is not saved. */
  readonly remove: (repoId: number) => Promise<Result<void, SavedError>>;
}

const ALREADY_SOURCED: SavedError = {
  code: 'already-sourced',
  messageKey: 'errors.saved.alreadySourced',
};

async function getSaved(db: RepoOrganizerDb, repoId: number): Promise<SavedRepo | null> {
  const saved = await db.savedRepos.get(repoId);
  return saved !== undefined && isLive(saved) ? saved : null;
}

function saveRepo(
  ctx: UserStoreContext,
  input: SaveRepoInput,
): Promise<Result<SavedRepo, SavedError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'saved.save', (meta) =>
    db.transaction('rw', db.repos, db.savedRepos, async () => {
      const repo = await db.repos.get(input.repoId);
      if (repo !== undefined && (repo.sources.starred || repo.sources.owned)) {
        return err(ALREADY_SOURCED);
      }
      const existing = await db.savedRepos.get(input.repoId);
      if (existing !== undefined && isLive(existing)) {
        return ok(existing);
      }
      const sync = liveMeta(meta, existing);
      const { repoId, nodeId, fullName } = input;
      const importBatchId = input.importBatchId ?? null;
      const record = savedRepoRecordSchema.parse({
        ...{ repoId, nodeId, fullName, savedAt: sync.updatedAt, importBatchId },
        ...sync,
      });
      await db.savedRepos.put(record);
      return ok(record);
    }),
  );
}

function removeSaved(ctx: UserStoreContext, repoId: number): Promise<Result<void, SavedError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'saved.remove', (meta) =>
    db.transaction('rw', db.savedRepos, async () => {
      const existing = await db.savedRepos.get(repoId);
      if (existing !== undefined && isLive(existing)) {
        const ended = { ...existing, ...tombstoneMeta(meta, existing) };
        await db.savedRepos.put(savedRepoRecordSchema.parse(ended));
      }
      return ok(undefined);
    }),
  );
}

export function createSavedStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): SavedStore {
  const ctx = userStoreContext(db, deps);
  return {
    get: (repoId) => getSaved(db, repoId),
    listLive: () => db.savedRepos.filter(isLive).toArray(),
    findAll: () => db.savedRepos.toArray(),
    save: (input) => saveRepo(ctx, input),
    remove: (repoId) => removeSaved(ctx, repoId),
  };
}
