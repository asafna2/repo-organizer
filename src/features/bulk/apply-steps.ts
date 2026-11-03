// The folder, follow-up and saved steps of a bulk apply (T6.05). Like the tag steps they run
// inside the apply's transaction, skip records that already are as asked, and return the undo
// patch of every record they wrote. They follow the rules of their stores: a follow-up date
// opens the follow-up again (folder-item-store.ts, follow-up-store.ts), and a save is only for a
// repository that is neither starred nor owned (saved-store.ts). A bulk save also brings back a
// gone row, as saving by name does, and an unsave turns gone a row left with no source (H1).
import { isUnsourced, retired } from '@/features/corpus/unsourced-repos';
import { folderItemRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import { deleted, opened } from '@/features/follow-ups/snooze';
import { repoRecordSchema } from '@/shared/db/schema';
import type { FolderItem, FollowUp, IsoDateTime, Repo, SavedRepo } from '@/shared/db/types';
import type { RecordPatch } from '@/shared/db/undo-types';
import { savedRepoRecordSchema } from '@/shared/db/user-schema';
import { isLive, liveMeta, tombstoneMeta } from '@/shared/sync-meta/sync-meta';
import type { ApplyContext } from './apply-tags';
import type { PlanChange } from './bulk-types';
import { repoPatch, stampOf } from './patches';

function idsOf(changes: readonly PlanChange[]): readonly number[] {
  return changes.map((change) => change.repoId);
}

export async function setFolderMembership(
  ctx: ApplyContext,
  folderId: string,
  member: boolean,
  changes: readonly PlanChange[],
): Promise<readonly RecordPatch[]> {
  const { db, meta } = ctx;
  const existing = await db.folderItems.bulkGet(idsOf(changes).map((id) => [folderId, id]));
  const written = changes.flatMap((change, index) => {
    const before = existing[index];
    const live = before !== undefined && isLive(before);
    if (live === member) {
      return [];
    }
    const sync =
      member || before === undefined ? liveMeta(meta, before) : tombstoneMeta(meta, before);
    const after: FolderItem = folderItemRecordSchema.parse({
      folderId,
      repoId: change.repoId,
      ...sync,
    });
    return [{ before, after }];
  });
  await db.folderItems.bulkPut(written.map((entry) => entry.after));
  return written.map(({ before, after }) => ({
    table: 'folderItems' as const,
    key: [folderId, after.repoId] as const,
    before: before ?? null,
    after: stampOf(after),
  }));
}

function followUpPatch(before: FollowUp | undefined, after: FollowUp): RecordPatch {
  return { table: 'followUps', key: after.repoId, before: before ?? null, after: stampOf(after) };
}

export async function setFollowUps(
  ctx: ApplyContext,
  dueAt: IsoDateTime,
  reason: string | null,
  changes: readonly PlanChange[],
): Promise<readonly RecordPatch[]> {
  const { db, meta } = ctx;
  const existing = await db.followUps.bulkGet([...idsOf(changes)]);
  const written = changes.flatMap((change, index) => {
    const before = existing[index];
    const live = before !== undefined && isLive(before) ? before : null;
    const unchanged =
      live?.status === 'open' &&
      live.snoozedUntil === null &&
      live.dueAt === dueAt &&
      live.reason === reason;
    if (unchanged) {
      return [];
    }
    const fields = { repoId: change.repoId, ...opened(dueAt, reason), ...liveMeta(meta, before) };
    return [{ before, after: followUpRecordSchema.parse(fields) }];
  });
  await db.followUps.bulkPut(written.map((entry) => entry.after));
  return written.map(({ before, after }) => followUpPatch(before, after));
}

export async function clearFollowUps(
  ctx: ApplyContext,
  changes: readonly PlanChange[],
): Promise<readonly RecordPatch[]> {
  const { db, meta } = ctx;
  const existing = await db.followUps.bulkGet([...idsOf(changes)]);
  const written = existing.flatMap((before) =>
    before !== undefined && isLive(before)
      ? [
          {
            before,
            after: followUpRecordSchema.parse({
              ...deleted(before),
              ...tombstoneMeta(meta, before),
            }),
          },
        ]
      : [],
  );
  await db.followUps.bulkPut(written.map((entry) => entry.after));
  return written.map(({ before, after }) => followUpPatch(before, after));
}

function savedPatch(before: SavedRepo | undefined, after: SavedRepo): RecordPatch {
  return { table: 'savedRepos', key: after.repoId, before: before ?? null, after: stampOf(after) };
}

async function putRow(ctx: ApplyContext, before: Repo, after: Repo): Promise<RecordPatch> {
  await ctx.db.repos.put(repoRecordSchema.parse(after));
  return repoPatch(before, after);
}

async function saveOne(
  ctx: ApplyContext,
  change: PlanChange,
  row: Repo | undefined,
  before: SavedRepo | undefined,
): Promise<readonly RecordPatch[]> {
  if (
    (row !== undefined && (row.sources.starred || row.sources.owned)) ||
    (before !== undefined && isLive(before))
  ) {
    return [];
  }
  const sync = liveMeta(ctx.meta, before);
  const after = savedRepoRecordSchema.parse({
    repoId: change.repoId,
    nodeId: row?.nodeId ?? null,
    fullName: row?.fullName ?? change.fullName,
    savedAt: sync.updatedAt,
    importBatchId: null,
    ...sync,
  });
  await ctx.db.savedRepos.put(after);
  const revived =
    row?.status === 'gone'
      ? [await putRow(ctx, row, { ...row, status: 'active', goneAt: null })]
      : [];
  return [savedPatch(before, after), ...revived];
}

async function unsaveOne(
  ctx: ApplyContext,
  row: Repo | undefined,
  before: SavedRepo | undefined,
): Promise<readonly RecordPatch[]> {
  if (before === undefined || !isLive(before)) {
    return [];
  }
  const after = savedRepoRecordSchema.parse({ ...before, ...tombstoneMeta(ctx.meta, before) });
  await ctx.db.savedRepos.put(after);
  const left =
    row !== undefined && isUnsourced(row)
      ? [await putRow(ctx, row, retired(row, after.updatedAt))]
      : [];
  return [savedPatch(before, after), ...left];
}

/** Saves (or unsaves) the planned repositories, one after the other. */
export async function setSaved(
  ctx: ApplyContext,
  save: boolean,
  changes: readonly PlanChange[],
): Promise<readonly RecordPatch[]> {
  const ids = [...idsOf(changes)];
  const rows = await ctx.db.repos.bulkGet(ids);
  const saved = await ctx.db.savedRepos.bulkGet(ids);
  let patches: readonly RecordPatch[] = [];
  for (const [index, change] of changes.entries()) {
    const written = save
      ? await saveOne(ctx, change, rows[index], saved[index])
      : await unsaveOne(ctx, rows[index], saved[index]);
    patches = [...patches, ...written];
  }
  return patches;
}
