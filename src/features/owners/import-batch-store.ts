// The import batches (T7.23, FR-19, PRD 3.3 `ImportBatch`, 3.7): one record per confirmed
// owner-page import, which the runner (import-runner.ts) and undo (undo-import.ts) read and
// change. Confirming a plan writes in one transaction: the folder named after the owner when the
// plan creates it (folder-store.ts), the batch with one item per repository (a save is done at
// once, a star waits as pending, a repository already in the library is skipped, also when it
// entered the library since the plan), and for each save its `SavedRepo` marked with the batch,
// its row through the sync's upsert (repo-store.ts) and its folder membership. A star leaves
// nothing local until GitHub starred it, since a row with no source and no save is swept as gone
// (corpus/unsourced-repos.ts); `recordStarred` then writes the starred row, the membership and
// the done item together. Only the device that confirmed a batch runs its stars (PRD 3.7).
import { createRepoStore } from '@/features/corpus/repo-store';
import { addFolderMembers } from '@/features/folders/folder-item-store';
import { createFolderStore } from '@/features/folders/folder-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type {
  GitHubRepoFields,
  ImportBatch,
  ImportBatchItem,
  ImportItemStatus,
  Repo,
} from '@/shared/db/types';
import { importBatchRecordSchema, savedRepoRecordSchema } from '@/shared/db/user-schema';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import type { ImportPlan, PlannedItem } from './import-plan';

export interface ImportBatchDeps extends UserStoreDeps {
  /** The star date of a repository the import starred, until a sync brings GitHub's. */
  readonly clock?: Clock;
}

export interface ImportBatchError {
  readonly messageKey: MessageKey;
}

export interface ImportBatchStore {
  /** A live batch, or null. */
  readonly get: (id: string) => Promise<ImportBatch | null>;
  /** The newest live batch of an owner (any device), or null. */
  readonly latestOf: (ownerLogin: string) => Promise<ImportBatch | null>;
  /** This device's batches that still wait for stars and are not undone, oldest first. */
  readonly withPending: () => Promise<readonly ImportBatch[]>;
  /** This device's id, as SyncMeta stamps it. */
  readonly deviceId: () => Promise<string>;
  /** Confirms a plan: see the file comment. */
  readonly create: (plan: ImportPlan) => Promise<Result<ImportBatch, ImportBatchError>>;
  /** After GitHub starred `repo`: its row, its membership and its done item, together. */
  readonly recordStarred: (
    batchId: string,
    repo: GitHubRepoFields,
  ) => Promise<Result<ImportBatch, ImportBatchError>>;
  readonly setStatus: (
    batchId: string,
    repoIds: readonly number[],
    status: ImportItemStatus,
  ) => Promise<Result<ImportBatch, ImportBatchError>>;
  readonly markUndone: (batchId: string) => Promise<Result<ImportBatch, ImportBatchError>>;
}

const BATCH_NOT_FOUND: ImportBatchError = { messageKey: 'errors.ownerImport.batchNotFound' };
const NO_SOURCES = { starred: false, owned: false } as const;
const NOT_SEEN = { starredRunId: null, ownedRunId: null } as const;

async function liveBatch(db: RepoOrganizerDb, id: string): Promise<ImportBatch | null> {
  const batch = await db.importBatches.get(id);
  return batch !== undefined && isLive(batch) ? batch : null;
}

/** Active and starred or owned, or saved: already in the library. */
async function inLibrary(db: RepoOrganizerDb, repoId: number): Promise<boolean> {
  const row = await db.repos.get(repoId);
  const saved = await db.savedRepos.get(repoId);
  const sourced = row?.status === 'active' && (row.sources.starred || row.sources.owned);
  return sourced || (saved !== undefined && isLive(saved));
}

function savedRow(repo: GitHubRepoFields, previous: Repo | undefined): Repo {
  const kept = { starredAt: previous?.starredAt ?? null, seen: previous?.seen ?? NOT_SEEN };
  const sources = previous?.sources ?? NO_SOURCES;
  return { ...repo, ...kept, sources, status: 'active', goneAt: null };
}

function starredRow(repo: GitHubRepoFields, previous: Repo | undefined, at: string): Repo {
  const sources = { starred: true, owned: previous?.sources.owned ?? false };
  const kept = { starredAt: previous?.starredAt ?? at, seen: previous?.seen ?? NOT_SEEN };
  return { ...repo, ...kept, sources, status: 'active', goneAt: null };
}

async function isLiveFolder(db: RepoOrganizerDb, id: string): Promise<boolean> {
  const folder = await db.folders.get(id);
  return folder !== undefined && isLive(folder);
}

async function addMember(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folderId: string | null,
  id: number,
) {
  if (folderId !== null && (await isLiveFolder(db, folderId))) {
    await addFolderMembers(db, meta, folderId, [id]);
  }
}

async function writeSave(
  ctx: UserStoreContext,
  meta: WriteMeta,
  batchId: string,
  repo: GitHubRepoFields,
  folderId: string | null,
): Promise<void> {
  const { db } = ctx;
  const sync = liveMeta(meta, await db.savedRepos.get(repo.id));
  const { id: repoId, nodeId, fullName } = repo;
  const record = { repoId, nodeId, fullName, savedAt: sync.updatedAt, importBatchId: batchId };
  await db.savedRepos.put(savedRepoRecordSchema.parse({ ...record, ...sync }));
  await createRepoStore(db, ctx.log).putMany([savedRow(repo, await db.repos.get(repo.id))]);
  await addMember(db, meta, folderId, repo.id);
}

function folderIdOf(item: PlannedItem, ownerFolderId: string | null): string | null {
  if (item.folder === null) {
    return null;
  }
  return item.folder.kind === 'owner' ? ownerFolderId : item.folder.id;
}

async function confirmItem(
  ctx: UserStoreContext,
  meta: WriteMeta,
  batchId: string,
  item: PlannedItem,
  folderId: string | null,
): Promise<ImportBatchItem> {
  const base = { repoId: item.repo.id, action: item.action, folderId };
  if (item.status === 'skipped' || (await inLibrary(ctx.db, item.repo.id))) {
    return { ...base, folderId: null, status: 'skipped' };
  }
  if (item.action === 'star') {
    return { ...base, status: 'pending' };
  }
  await writeSave(ctx, meta, batchId, item.repo, folderId);
  return { ...base, status: 'done' };
}

interface OwnerFolder {
  readonly id: string | null;
  readonly created: boolean;
}

/** The owner's folder: the reused one, one created now, or one of that name made meanwhile. */
async function ownerFolderOf(
  ctx: UserStoreContext,
  plan: ImportPlan,
): Promise<Result<OwnerFolder, ImportBatchError>> {
  const wanted = plan.ownerFolder;
  if (wanted === null) {
    return ok({ id: null, created: false });
  }
  if (wanted.existingId !== null && (await isLiveFolder(ctx.db, wanted.existingId))) {
    return ok({ id: wanted.existingId, created: false });
  }
  const folders = createFolderStore(ctx.db, { meta: ctx.meta, newId: ctx.newId, logger: ctx.log });
  const created = await folders.create({ name: wanted.name });
  if (created.success) {
    return ok({ id: created.data.id, created: true });
  }
  return created.error.code === 'duplicate-name'
    ? ok({ id: created.error.existing.id, created: false })
    : err({ messageKey: created.error.messageKey });
}

function createBatch(
  ctx: UserStoreContext,
  plan: ImportPlan,
): Promise<Result<ImportBatch, ImportBatchError>> {
  return guardedWrite(ctx, 'importBatches.create', async (meta) => {
    const folder = await ownerFolderOf(ctx, plan);
    if (!folder.success) {
      return folder;
    }
    const id = ctx.newId();
    let items: readonly ImportBatchItem[] = [];
    for (const item of plan.items) {
      const folderId = folderIdOf(item, folder.data.id);
      items = [...items, await confirmItem(ctx, meta, id, item, folderId)];
    }
    const sync = liveMeta(meta);
    const created = folder.data.created && folder.data.id !== null ? [folder.data.id] : [];
    const batch = importBatchRecordSchema.parse({
      ...{ id, ownerLogin: plan.ownerLogin, originDeviceId: meta.deviceId },
      ...{ createdAt: sync.updatedAt, createdFolderIds: created, items, undoneAt: null },
      ...sync,
    });
    await ctx.db.importBatches.put(batch);
    return ok(batch);
  });
}

function withStatus(
  items: readonly ImportBatchItem[],
  repoIds: readonly number[],
  status: ImportItemStatus,
): readonly ImportBatchItem[] {
  const ids: ReadonlySet<number> = new Set(repoIds);
  return items.map((item) => (ids.has(item.repoId) ? { ...item, status } : item));
}

interface BatchChange {
  readonly items?: readonly ImportBatchItem[];
  /** Stamps `undoneAt` with the write's stamp. */
  readonly undone?: true;
}

async function putBatch(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  batch: ImportBatch,
  change: BatchChange,
): Promise<ImportBatch> {
  const sync = liveMeta(meta, batch);
  const undoneAt = change.undone === true ? sync.updatedAt : batch.undoneAt;
  const items = change.items ?? batch.items;
  const record = importBatchRecordSchema.parse({ ...batch, items, undoneAt, ...sync });
  await db.importBatches.put(record);
  return record;
}

/** Runs `change` on a live batch inside one write. */
function changeBatch(
  ctx: UserStoreContext,
  operation: string,
  batchId: string,
  change: (batch: ImportBatch, meta: WriteMeta) => Promise<ImportBatch>,
): Promise<Result<ImportBatch, ImportBatchError>> {
  return guardedWrite(ctx, operation, async (meta) => {
    const batch = await liveBatch(ctx.db, batchId);
    return batch === null ? err(BATCH_NOT_FOUND) : ok(await change(batch, meta));
  });
}

function recordStarred(
  ctx: UserStoreContext,
  clock: Clock,
  batchId: string,
  repo: GitHubRepoFields,
): Promise<Result<ImportBatch, ImportBatchError>> {
  const { db } = ctx;
  return changeBatch(ctx, 'importBatches.star', batchId, async (batch, meta) => {
    const item = batch.items.find((candidate) => candidate.repoId === repo.id);
    if (item?.status !== 'pending') {
      return batch;
    }
    const at = new Date(clock.now()).toISOString();
    await createRepoStore(db, ctx.log).putMany([starredRow(repo, await db.repos.get(repo.id), at)]);
    const saved = await db.savedRepos.get(repo.id);
    if (saved !== undefined && isLive(saved)) {
      // Saved meanwhile: the star takes its place (FR-19).
      await db.savedRepos.put(
        savedRepoRecordSchema.parse({ ...saved, ...tombstoneMeta(meta, saved) }),
      );
    }
    await addMember(db, meta, item.folderId, repo.id);
    return putBatch(db, meta, batch, { items: withStatus(batch.items, [repo.id], 'done') });
  });
}

function newestFirst(a: ImportBatch, b: ImportBatch): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || (a.id < b.id ? 1 : -1);
}

async function withPending(ctx: UserStoreContext): Promise<readonly ImportBatch[]> {
  const deviceId = (await ctx.meta.forWrite()).deviceId;
  const batches = await ctx.db.importBatches.toArray();
  return batches
    .filter(
      (batch) =>
        isLive(batch) &&
        batch.undoneAt === null &&
        batch.originDeviceId === deviceId &&
        batch.items.some((item) => item.status === 'pending'),
    )
    .toSorted((a, b) => -newestFirst(a, b));
}

export function createImportBatchStore(
  db: RepoOrganizerDb,
  deps: ImportBatchDeps = {},
): ImportBatchStore {
  const ctx = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  return {
    get: (id) => liveBatch(db, id),
    latestOf: async (ownerLogin) => {
      const login = ownerLogin.toLowerCase();
      const batches = await db.importBatches
        .filter((batch) => isLive(batch) && batch.ownerLogin.toLowerCase() === login)
        .toArray();
      return batches.toSorted(newestFirst)[0] ?? null;
    },
    withPending: () => withPending(ctx),
    deviceId: async () => (await ctx.meta.forWrite()).deviceId,
    create: (plan) => createBatch(ctx, plan),
    recordStarred: (batchId, repo) => recordStarred(ctx, clock, batchId, repo),
    setStatus: (batchId, repoIds, status) =>
      changeBatch(ctx, 'importBatches.status', batchId, (batch, meta) =>
        putBatch(db, meta, batch, { items: withStatus(batch.items, repoIds, status) }),
      ),
    markUndone: (batchId) =>
      changeBatch(ctx, 'importBatches.undone', batchId, (batch, meta) =>
        putBatch(db, meta, batch, { undone: true }),
      ),
  };
}
