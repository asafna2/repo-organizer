// The local side of an unstar (T6.07, T6.13), one transaction per repository: after GitHub
// confirmed a `DELETE`, the row loses its star (reconcile.ts `withoutSource`, so a repository with
// no other source leaves the library, its data kept, FR-02), or with keep-as-saved (D49) a
// `SavedRepo` keeps it in the library; the patches join the run's one undo entry, created by the
// first success. After a `PUT` on undo, the patches of that repository are written back
// (record-restore.ts) and leave the entry, which is deleted once empty. A repository whose row or
// save was changed since cannot be undone and leaves the entry too.
import { withoutSource } from '@/features/corpus/reconcile';
import { retireUnsourced } from '@/features/corpus/unsourced-repos';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { RecordPatch, RestarItem, UndoEntry } from '@/shared/db/undo-types';
import { savedRepoRecordSchema } from '@/shared/db/user-schema';
import { guardedWrite, type UserStoreContext, type UserStoreError } from '@/shared/db/user-store';
import { ok, type Result } from '@/shared/result';
import { isLive, liveMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { corpusStateOf, repoIdOfPatch, repoPatch, sameCorpusState, stampOf } from './patches';
import { runInverse, type InverseOutcome } from './record-restore';
import { recordUndoEntry } from './undo-log';
import { undoEntrySchema } from './undo-schema';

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

function withCount(entry: UndoEntry, restar: readonly RestarItem[]): UndoEntry {
  return { ...entry, restar, label: { ...entry.label, count: restar.length } };
}

async function appendToEntry(
  ctx: UserStoreContext,
  entryId: string | null,
  patches: readonly RecordPatch[],
  item: RestarItem,
  now: number,
): Promise<string> {
  const { db } = ctx;
  const existing = entryId === null ? undefined : await db.undoLog.get(entryId);
  if (existing === undefined) {
    const label = { action: 'unstar' as const, count: 1, name: null, target: null };
    const entry = { id: ctx.newId(), label, inverse: patches, restar: [item] };
    return (await recordUndoEntry(db, entry, now)).id;
  }
  const grown = withCount(existing, [...existing.restar, item]);
  await db.undoLog.put(
    undoEntrySchema.parse({ ...grown, inverse: [...existing.inverse, ...patches] }),
  );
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

/** The patches of one repository in an unstar entry. */
export function patchesOf(entry: UndoEntry, repoId: number): readonly RecordPatch[] {
  return entry.inverse.filter((patch) => repoIdOfPatch(patch) === repoId);
}

/** Whether nothing changed the repository's row or save since the unstar left them. */
export async function stillAsLeft(
  db: RepoOrganizerDb,
  patches: readonly RecordPatch[],
): Promise<boolean> {
  for (const patch of patches) {
    if (patch.table === 'repos') {
      const row = await db.repos.get(patch.key);
      if (row === undefined || !sameCorpusState(corpusStateOf(row), patch.after)) {
        return false;
      }
    } else if (patch.table === 'savedRepos') {
      const saved = await db.savedRepos.get(patch.key);
      const same =
        saved?.updatedAt === patch.after.updatedAt && saved.deviceId === patch.after.deviceId;
      if (!same) {
        return false;
      }
    }
  }
  return true;
}

async function withoutRepo(db: RepoOrganizerDb, entry: UndoEntry, repoId: number): Promise<void> {
  const restar = entry.restar.filter((item) => item.repoId !== repoId);
  if (restar.length === 0) {
    await db.undoLog.delete(entry.id);
    return;
  }
  const inverse = entry.inverse.filter((patch) => repoIdOfPatch(patch) !== repoId);
  await db.undoLog.put(undoEntrySchema.parse({ ...withCount(entry, restar), inverse }));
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
    const outcome = restore
      ? await runInverse(db, meta, patchesOf(entry, repoId))
      : { restored: 0, stale: [] };
    await withoutRepo(db, entry, repoId);
    if (restore) {
      await retireRow(db, repoId, clock.now());
    }
    return ok(outcome);
  });
}
