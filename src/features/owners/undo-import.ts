// Undo of a whole owner import (T7.23, FR-19, D47, PRD 3.7). It needs a batch that is not undone,
// made on this device (only the device that ran the stars undoes them: one writer per batch) and
// with no star still pending. `startUndo` ends at once, in one transaction, the saves the batch
// added (only a live `SavedRepo` marked with the batch) and their memberships, and marks the
// batch as undoing in storage.local (`import.undo`), so a stopped worker goes on with it.
// `continueUndo` then removes the stars the batch added, one `DELETE` per slot of the shared
// write bucket, each followed by its row and membership in one transaction; a star the user
// removed meanwhile only loses its membership. At the end it deletes the folders the batch
// created while they are empty (no repository, subfolder or link) and as the import made them (no
// note, no change since: a data loss found in the user's testing), and stamps `undoneAt`. A far
// slot or a rate limit waits for the `import:resume` alarm; a revoked token, a missing permission
// or a star GitHub refuses ends the undo with the batch not undone, so it can be tried again.
import { z } from 'zod';
import { withoutSource } from '@/features/corpus/reconcile';
import type { LockStorage } from '@/features/corpus/sync-lock';
import { isUnsourced, retired } from '@/features/corpus/unsourced-repos';
import { folderItemRecordSchema } from '@/features/folders/folder-schema';
import { createFolderStore } from '@/features/folders/folder-store';
import {
  GitHubAuthError,
  GitHubHttpError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { unstarRepo } from '@/features/github-api/starred-api';
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { Folder, ImportBatch, ImportBatchItem } from '@/shared/db/types';
import { savedRepoRecordSchema } from '@/shared/db/user-schema';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { isLive, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import type { ImportBatchDeps, ImportBatchStore } from './import-batch-store';
import { IMPORT_MAX_WAIT_MS, RETRY_SOON_MS, retryAtOf, type RunOutcome } from './import-runner';

/** storage.local: the batches of this device whose undo is under way. */
export const UNDO_MARKER_KEY = 'import.undo';
const UNDO_MARKER_MAX = 50;

export type MarkerStorage = LockStorage;

export interface UndoDeps {
  readonly db: RepoOrganizerDb;
  /** The stamps and ids of the local writes; the batch store shares them. */
  readonly storeDeps: ImportBatchDeps;
  readonly store: ImportBatchStore;
  /** The REST client of the stored token; null when there is none. */
  readonly client: () => Promise<GitHubClient | null>;
  readonly throttle: WriteThrottle;
  readonly clock: Clock;
  readonly storage: MarkerStorage;
  /** IMPORT_MAX_WAIT_MS by default. */
  readonly maxWaitMs?: number;
  readonly logger?: Logger;
}

const markerSchema = z.strictObject({
  v: z.literal(1),
  batches: z.array(z.string().min(1).max(64)).max(UNDO_MARKER_MAX).readonly(),
});

type StarStep = { readonly kind: 'next' } | { readonly kind: 'failed' } | RunOutcome;

const NEXT: StarStep = { kind: 'next' };

/** Why a batch cannot be undone now. */
export type UndoBlock =
  'errors.ownerImport.undone' | 'errors.ownerImport.otherDevice' | 'errors.ownerImport.pending';

/** Why a batch cannot be undone now, or null. An undo under way may always go on. */
export function undoBlockOf(
  batch: ImportBatch,
  deviceId: string,
  undoing: boolean,
): UndoBlock | null {
  if (batch.undoneAt !== null) {
    return 'errors.ownerImport.undone';
  }
  if (batch.originDeviceId !== deviceId) {
    return 'errors.ownerImport.otherDevice';
  }
  const pending = batch.items.some((item) => item.status === 'pending');
  return pending && !undoing ? 'errors.ownerImport.pending' : null;
}

/** The batches whose undo is under way on this device. */
export async function undoingBatches(storage: MarkerStorage): Promise<readonly string[]> {
  const parsed = markerSchema.safeParse((await storage.get(UNDO_MARKER_KEY))[UNDO_MARKER_KEY]);
  return parsed.success ? parsed.data.batches : [];
}

async function setUndoing(storage: MarkerStorage, batchId: string, on: boolean): Promise<void> {
  const others = (await undoingBatches(storage)).filter((id) => id !== batchId);
  const batches = on ? [...others, batchId].slice(-UNDO_MARKER_MAX) : others;
  await (batches.length === 0
    ? storage.remove(UNDO_MARKER_KEY)
    : storage.set({ [UNDO_MARKER_KEY]: { v: 1, batches } }));
}

function waitingFor(retryAt: number): RunOutcome {
  return { status: 'waiting', retryAt };
}

/** Ends the live membership of `repoId` in `folderId`; inside the caller's transaction. */
async function endMember(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folderId: string | null,
  repoId: number,
): Promise<void> {
  const member = folderId === null ? undefined : await db.folderItems.get([folderId, repoId]);
  if (member !== undefined && isLive(member)) {
    const ended = folderItemRecordSchema.parse({ ...member, ...tombstoneMeta(meta, member) });
    await db.folderItems.put(ended);
  }
}

async function endSave(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  batchId: string,
  item: ImportBatchItem,
): Promise<void> {
  const saved = await db.savedRepos.get(item.repoId);
  if (saved !== undefined && isLive(saved) && saved.importBatchId === batchId) {
    const ended = savedRepoRecordSchema.parse({ ...saved, ...tombstoneMeta(meta, saved) });
    await db.savedRepos.put(ended);
    const row = await db.repos.get(item.repoId);
    if (row !== undefined && isUnsourced(row)) {
      await db.repos.put(repoRecordSchema.parse(retired(row, ended.updatedAt)));
    }
  }
  await endMember(db, meta, item.folderId, item.repoId);
}

function doneOf(batch: ImportBatch, action: ImportBatchItem['action']): readonly ImportBatchItem[] {
  return batch.items.filter((item) => item.action === action && item.status === 'done');
}

/** Checks the batch, ends its saves at once and marks its undo as under way. */
export async function startUndo(
  deps: UndoDeps,
  batchId: string,
): Promise<Result<ImportBatch, MessageKey>> {
  const batch = await deps.store.get(batchId);
  if (batch === null) {
    return err('errors.ownerImport.batchNotFound');
  }
  const undoing = (await undoingBatches(deps.storage)).includes(batchId);
  const block = undoBlockOf(batch, await deps.store.deviceId(), undoing);
  if (block !== null) {
    return err(block);
  }
  const ctx = userStoreContext(deps.db, deps.storeDeps);
  const ended = await guardedWrite(
    ctx,
    'importBatches.undoSaves',
    async (meta): Promise<Result<undefined, UserStoreError>> => {
      for (const item of doneOf(batch, 'save')) {
        await endSave(deps.db, meta, batch.id, item);
      }
      return ok(undefined);
    },
  );
  if (!ended.success) {
    return err(ended.error.messageKey);
  }
  await setUndoing(deps.storage, batchId, true);
  return ok(batch);
}

/** After GitHub removed the star (or it was gone): the row and the membership together. */
function recordUnstarred(
  ctx: UserStoreContext,
  item: ImportBatchItem,
): Promise<Result<undefined, UserStoreError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'importBatches.undoStar', async (meta) => {
    const row = await db.repos.get(item.repoId);
    if (row?.sources.starred === true) {
      const saved = await db.savedRepos.get(item.repoId);
      const keep = saved !== undefined && isLive(saved);
      const after = withoutSource(row, 'starred', meta.stamp(), keep);
      await db.repos.put(repoRecordSchema.parse(after));
    }
    await endMember(db, meta, item.folderId, item.repoId);
    return ok(undefined);
  });
}

/** A refusal every later DELETE would meet too. */
function stopKeyOf(error: GitHubApiError): MessageKey | null {
  if (error instanceof GitHubAuthError) {
    return 'errors.github.auth';
  }
  return error instanceof GitHubHttpError && error.status === 403
    ? 'errors.bulk.noStarPermission'
    : null;
}

async function stopUndo(deps: UndoDeps, batchId: string, messageKey: MessageKey) {
  await setUndoing(deps.storage, batchId, false);
  return { status: 'stopped', messageKey } as const;
}

function isGone(result: Result<void, GitHubApiError>): boolean {
  return !result.success && result.error instanceof GitHubHttpError && result.error.status === 404;
}

/** What a refused DELETE means for the undo. */
async function refused(deps: UndoDeps, batchId: string, error: GitHubApiError) {
  const stop = stopKeyOf(error);
  if (stop !== null) {
    return stopUndo(deps, batchId, stop);
  }
  const retryAt = await retryAtOf(deps, error);
  return retryAt === null ? ({ kind: 'failed' } as const) : waitingFor(retryAt);
}

/** Removes one star through the bucket; what the run does next. */
async function unstarOne(
  deps: UndoDeps,
  client: GitHubClient,
  batchId: string,
  item: ImportBatchItem,
): Promise<StarStep> {
  const ctx = userStoreContext(deps.db, deps.storeDeps);
  const row = await deps.db.repos.get(item.repoId);
  if (row?.sources.starred !== true) {
    await recordUnstarred(ctx, item);
    return NEXT;
  }
  const slot = await deps.throttle.take({ maxWaitMs: deps.maxWaitMs ?? IMPORT_MAX_WAIT_MS });
  if (slot.kind !== 'granted') {
    return waitingFor(slot.kind === 'deferred' ? slot.retryAt : deps.clock.now());
  }
  const result = await unstarRepo(client, row.fullName);
  await deps.throttle.report(result);
  if (!result.success && !isGone(result)) {
    return refused(deps, batchId, result.error);
  }
  const recorded = await recordUnstarred(ctx, item);
  return recorded.success ? NEXT : waitingFor(deps.clock.now() + RETRY_SOON_MS);
}

async function isEmptyFolder(db: RepoOrganizerDb, id: string): Promise<boolean> {
  const items = await db.folderItems.where('folderId').equals(id).filter(isLive).count();
  const links = await db.links.where('folderId').equals(id).filter(isLive).count();
  const children = await db.folders
    .filter((folder) => isLive(folder) && folder.parentId === id)
    .count();
  return items + links + children === 0;
}

/**
 * Data loss found in the user's testing (2026-11-08): whether the folder is still as the import
 * made it. A note (`description`) is the user's own writing, and a stamp after the batch's means
 * the user renamed, moved or wrote in it since (stamps only grow on a device, PRD 3.3).
 */
export function isAsImported(folder: Folder, batch: ImportBatch): boolean {
  const noted = folder.description !== null && folder.description.trim() !== '';
  return !noted && Date.parse(folder.updatedAt) <= Date.parse(batch.createdAt);
}

/**
 * Deletes each folder the batch created while the user left it as the import made it and it
 * holds no repository, subfolder or link; any other folder stays, without the batch's items.
 */
async function removeEmptyFolders(deps: UndoDeps, batch: ImportBatch): Promise<void> {
  const folders = createFolderStore(deps.db, deps.storeDeps);
  for (const id of batch.createdFolderIds) {
    const folder = await folders.findById(id);
    if (folder !== null && isAsImported(folder, batch) && (await isEmptyFolder(deps.db, id))) {
      await folders.remove(id);
    }
  }
}

async function finishUndo(deps: UndoDeps, batch: ImportBatch): Promise<RunOutcome> {
  await removeEmptyFolders(deps, batch);
  const marked = await deps.store.markUndone(batch.id);
  if (!marked.success) {
    return waitingFor(deps.clock.now() + RETRY_SOON_MS);
  }
  await setUndoing(deps.storage, batch.id, false);
  return { status: 'done' };
}

/** Removes the stars of an undo under way, then finishes it; see the file comment. */
export async function continueUndo(deps: UndoDeps, batch: ImportBatch): Promise<RunOutcome> {
  const stars = doneOf(batch, 'star');
  const client = stars.length === 0 ? null : await deps.client();
  if (stars.length > 0 && client === null) {
    return stopUndo(deps, batch.id, 'errors.sync.noToken');
  }
  let failed = 0;
  for (const item of stars) {
    const step = client === null ? NEXT : await unstarOne(deps, client, batch.id, item);
    if ('status' in step) {
      return step;
    }
    failed += step.kind === 'failed' ? 1 : 0;
  }
  return failed > 0
    ? stopUndo(deps, batch.id, 'errors.ownerImport.undoIncomplete')
    : finishUndo(deps, batch);
}
