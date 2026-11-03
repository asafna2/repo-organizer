// The tag steps of a bulk apply (T6.05): resolve the step's tag in the database and put it on, or
// take it off, the planned repositories. They run inside the apply's transaction and return the
// undo patch of every record they wrote; a record that already is as asked is not written (the
// plan may be stale). A new tag follows the tag store: a tombstone of the same name comes back
// with its id (the unique `normalized` index, PRD 3.4).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RepoTag, RepoTagOrigin, Tag } from '@/shared/db/types';
import type { RecordPatch } from '@/shared/db/undo-types';
import { repoTagRecordSchema, tagRecordSchema } from '@/shared/db/user-schema';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import type { PlanChange, ResolvedTag } from './bulk-types';
import { stampOf } from './patches';

export interface ApplyContext {
  readonly db: RepoOrganizerDb;
  readonly meta: WriteMeta;
  readonly newId: () => string;
}

export interface ResolvedForApply {
  readonly tag: Tag;
  readonly patches: readonly RecordPatch[];
}

function tagPatch(before: Tag | undefined, after: Tag): RecordPatch {
  return { table: 'tags', key: after.id, before: before ?? null, after: stampOf(after) };
}

/** The live tag of the step, created or revived for a new name; null when it is gone. */
export async function resolveTagForApply(
  ctx: ApplyContext,
  tag: ResolvedTag,
): Promise<ResolvedForApply | null> {
  const { db, meta } = ctx;
  if (tag.kind === 'existing') {
    const found = await db.tags.get(tag.id);
    return found !== undefined && isLive(found) ? { tag: found, patches: [] } : null;
  }
  const holder = await db.tags.where('normalized').equals(tag.normalized).first();
  if (holder !== undefined && isLive(holder)) {
    return { tag: holder, patches: [] };
  }
  const created = tagRecordSchema.parse({
    id: holder?.id ?? ctx.newId(),
    name: tag.name,
    normalized: tag.normalized,
    color: null,
    ...liveMeta(meta, holder),
  });
  await db.tags.put(created);
  return { tag: created, patches: [tagPatch(holder, created)] };
}

function repoTagPatch(before: RepoTag | undefined, after: RepoTag): RecordPatch {
  return {
    table: 'repoTags',
    key: [after.repoId, after.tagId],
    before: before ?? null,
    after: stampOf(after),
  };
}

async function writeRepoTags(
  db: RepoOrganizerDb,
  written: readonly { readonly before: RepoTag | undefined; readonly after: RepoTag }[],
): Promise<readonly RecordPatch[]> {
  await db.repoTags.bulkPut(written.map((entry) => entry.after));
  return written.map((entry) => repoTagPatch(entry.before, entry.after));
}

export async function addTagTo(
  ctx: ApplyContext,
  tag: Tag,
  origin: RepoTagOrigin,
  changes: readonly PlanChange[],
): Promise<readonly RecordPatch[]> {
  const { db, meta } = ctx;
  const existing = await db.repoTags.bulkGet(changes.map((change) => [change.repoId, tag.id]));
  const written = changes.flatMap((change, index) => {
    const before = existing[index];
    if (before !== undefined && isLive(before)) {
      return [];
    }
    const fields = { repoId: change.repoId, tagId: tag.id, origin };
    return [{ before, after: repoTagRecordSchema.parse({ ...fields, ...liveMeta(meta, before) }) }];
  });
  return writeRepoTags(db, written);
}

export async function removeTagFrom(
  ctx: ApplyContext,
  tagId: string,
  changes: readonly PlanChange[],
): Promise<readonly RecordPatch[]> {
  const { db, meta } = ctx;
  const existing = await db.repoTags.bulkGet(changes.map((change) => [change.repoId, tagId]));
  const written = existing.flatMap((before) =>
    before !== undefined && isLive(before)
      ? [
          {
            before,
            after: repoTagRecordSchema.parse({ ...before, ...tombstoneMeta(meta, before) }),
          },
        ]
      : [],
  );
  return writeRepoTags(db, written);
}
