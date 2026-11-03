// The local side of an unstar (T6.07, T6.13), one transaction per repository: after GitHub
// confirmed a `DELETE`, the row loses its star (reconcile.ts `withoutSource`, so a repository with
// no other source leaves the library, its data kept, FR-02), or with keep-as-saved (D49) a
// `SavedRepo` keeps it in the library; the patches join the run's one undo entry, created by the
// first success. After a `PUT` on undo, the patches of that repository are written back
// (record-restore.ts) and leave the entry, which is deleted once empty. A repository whose row or
// save was changed since cannot be undone and leaves the entry too.
import { withoutSource } from '@/features/corpus/reconcile';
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

async function unstarLocally(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  repoId: number,
  keepSaved: boolean,
): Promise<readonly RecordPatch[]> {
  const row = await db.repos.get(repoId);
  if (row === undefined) {
    return [];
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

/** After a successful DELETE: the local change and its patches, in one transaction. */
export function recordUnstar(
  ctx: UserStoreContext,
  clock: Clock,
  entryId: string | null,
  item: RestarItem,
  keepSaved: boolean,
): Promise<Result<string, UserStoreError>> {
  return guardedWrite(ctx, 'unstar.record', async (meta) => {
    const patches = await unstarLocally(ctx.db, meta, item.repoId, keepSaved);
    return ok(await appendToEntry(ctx, entryId, patches, item, clock.now()));
  });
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

/**
 * After a successful PUT on undo, or (`restore` false) when the repository cannot be undone:
 * writes its patches back when asked, and takes the repository out of the entry.
 */
export function settleRepo(
  ctx: UserStoreContext,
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
    return ok(outcome);
  });
}
