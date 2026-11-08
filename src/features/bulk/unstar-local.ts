// The local side of an unstar (T6.07, T6.13), one transaction per repository: after GitHub
// confirmed a `DELETE`, the row loses its star (reconcile.ts `withoutSource`, so a repository with
// no other source leaves the library, its data kept, FR-02), or with keep-as-saved (D49) a
// `SavedRepo` keeps it in the library. A repository that is no longer starred here gets no write
// (review M2). The patches join the run's one undo entry, created by the first success, as one
// item row (review M4: constant cost a success). After a `PUT` on undo, the patches of that
// repository are written back (record-restore.ts) and its item leaves the entry, which is
// deleted once empty. A repository whose row or save was changed since cannot be undone and
// leaves the entry too.
import { withoutSource } from '@/features/corpus/reconcile';
import { retireUnsourced } from '@/features/corpus/unsourced-repos';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { RecordPatch, RestarItem, UndoEntry, UndoItem } from '@/shared/db/undo-types';
import { savedRepoRecordSchema } from '@/shared/db/user-schema';
import { guardedWrite, type UserStoreContext, type UserStoreError } from '@/shared/db/user-store';
import { ok, type Result } from '@/shared/result';
import { isLive, liveMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { repoPatch, stampOf } from './patches';
import { inspectInverse, runInverse, type InverseOutcome } from './record-restore';
import { recordUndoEntry } from './undo-log';
import { undoEntrySchema, undoItemSchema } from './undo-schema';

/** Whether the repository is starred here now; the runner asks before each DELETE (M2). */
export async function isStarredHere(db: RepoOrganizerDb, repoId: number): Promise<boolean> {
  return (await db.repos.get(repoId))?.sources.starred === true;
}

/** The patches of the local unstar; null, with nothing written, when it is not starred here. */
async function unstarLocally(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  repoId: number,
  keepSaved: boolean,
): Promise<readonly RecordPatch[] | null> {
  const row = await db.repos.get(repoId);
  if (row === undefined || !row.sources.starred) {
    return null;
  }
  const saved = await db.savedRepos.get(repoId);
  const savedLive = saved !== undefined && isLive(saved);
  const keep = keepSaved && !row.sources.owned && !savedLive;
  const after = repoRecordSchema.parse(
    withoutSource(row, 'starred', meta.stamp(), keep || savedLive),
  );
  await db.repos.put(after);
  if (!keep) {
    return [repoPatch(row, after)];
  }
  const sync = liveMeta(meta, saved);
  const record = savedRepoRecordSchema.parse({
    ...{ repoId, nodeId: row.nodeId, fullName: row.fullName, savedAt: sync.updatedAt },
    ...{ importBatchId: null, ...sync },
  });
  await db.savedRepos.put(record);
  const savedPatch: RecordPatch = {
    table: 'savedRepos',
    key: repoId,
    before: saved ?? null,
    after: stampOf(record),
  };
  return [repoPatch(row, after), savedPatch];
}

function withCount(entry: UndoEntry, count: number): UndoEntry {
  return undoEntrySchema.parse({ ...entry, label: { ...entry.label, count } });
}

/** Joins the run's entry with one item, or starts the entry; the header stays small. */
async function appendToEntry(
  ctx: UserStoreContext,
  entryId: string | null,
  patches: readonly RecordPatch[],
  item: RestarItem,
  now: number,
): Promise<string> {
  const { db } = ctx;
  const existing = entryId === null ? undefined : await db.undoLog.get(entryId);
  const body = { repoId: item.repoId, patches, restar: item };
  if (existing === undefined) {
    const label = { action: 'unstar' as const, count: 1, name: null, target: null };
    return (await recordUndoEntry(db, { id: ctx.newId(), label }, [body], now)).id;
  }
  const last = await db.undoItems.where('entryId').equals(existing.id).last();
  const seq = (last?.seq ?? -1) + 1;
  await db.undoItems.put(undoItemSchema.parse({ ...body, entryId: existing.id, seq }));
  await db.undoLog.put(withCount(existing, existing.label.count + 1));
  return existing.id;
}

export interface RecordedUnstar {
  /** The run's undo entry; unchanged when nothing was recorded. */
  readonly entryId: string | null;
  /** False when the repository was no longer starred here: nothing was written (M2). */
  readonly recorded: boolean;
}

/**
 * After a successful DELETE: the local change and its patches, in one transaction. A repository
 * that is no longer starred here (a sync or another run got there first) gets no write and no
 * undo item: the undo must never star what was not starred before the action.
 */
export function recordUnstar(
  ctx: UserStoreContext,
  clock: Clock,
  entryId: string | null,
  item: RestarItem,
  keepSaved: boolean,
): Promise<Result<RecordedUnstar, UserStoreError>> {
  return guardedWrite(
    ctx,
    'unstar.record',
    async (meta): Promise<Result<RecordedUnstar, never>> => {
      const patches = await unstarLocally(ctx.db, meta, item.repoId, keepSaved);
      if (patches === null) {
        return ok({ entryId, recorded: false });
      }
      const id = await appendToEntry(ctx, entryId, patches, item, clock.now());
      return ok({ entryId: id, recorded: true });
    },
  );
}

/** The item of one repository in an unstar entry; undefined when it left the entry. */
export function repoItem(
  db: RepoOrganizerDb,
  entryId: string,
  repoId: number,
): Promise<UndoItem | undefined> {
  return db.undoItems.where('[entryId+repoId]').equals([entryId, repoId]).first();
}

/** Whether nothing changed the repository's row or save since the unstar left them. */
export async function stillAsLeft(
  db: RepoOrganizerDb,
  patches: readonly RecordPatch[],
): Promise<boolean> {
  return (await inspectInverse(db, patches)).stale.length === 0;
}

/** Takes the repository out of the entry; the entry goes once no repository is left. */
async function withoutRepo(db: RepoOrganizerDb, entry: UndoEntry, repoId: number): Promise<void> {
  const removed = await db.undoItems.where('[entryId+repoId]').equals([entry.id, repoId]).delete();
  const count = entry.label.count - removed;
  if (count > 0) {
    await db.undoLog.put(withCount(entry, count));
    return;
  }
  await db.undoLog.delete(entry.id);
  await db.undoItems.where('entryId').equals(entry.id).delete();
}

/** The row turns gone when the settle left it with no source and no live save (L3). */
async function retireRow(db: RepoOrganizerDb, repoId: number, at: number): Promise<void> {
  const row = await db.repos.get(repoId);
  if (row !== undefined) {
    await retireUnsourced(db, [row], new Date(at).toISOString());
  }
}

/**
 * After a successful PUT on undo, or (`restore` false) when the repository cannot be undone:
 * writes its patches back when asked, and takes the repository out of the entry. A patch that
 * went stale since the check may leave the row without a source: it turns gone, as after the
 * generic undo (review L3).
 */
export function settleRepo(
  ctx: UserStoreContext,
  clock: Clock,
  entryId: string,
  repoId: number,
  restore: boolean,
): Promise<Result<InverseOutcome, UserStoreError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'unstar.undo', async (meta) => {
    const entry = await db.undoLog.get(entryId);
    if (entry === undefined) {
      return ok({ restored: 0, stale: [] });
    }
    const patches = (await repoItem(db, entryId, repoId))?.patches ?? [];
    const outcome = restore ? await runInverse(db, meta, patches) : { restored: 0, stale: [] };
    await withoutRepo(db, entry, repoId);
    if (restore) {
      await retireRow(db, repoId, clock.now());
    }
    return ok(outcome);
  });
}
