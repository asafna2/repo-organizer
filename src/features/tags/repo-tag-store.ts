// Tags on repositories (FR-03, T3.06): one `repoTags` record per tag on a repository, with its own
// tombstone, so an add on one device and a remove on another merge correctly (PRD 3.7). Adding is
// idempotent, and `setTags` writes the removals as well as the additions: a removed tag stays
// removed after a reload, the bug BGSM #76 had ("Save doesn't work for removed tags").
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RepoTag, RepoTagOrigin } from '@/shared/db/types';
import { repoTagRecordSchema } from '@/shared/db/user-schema';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';

export type RepoTagError =
  { readonly code: 'tag-not-found'; readonly messageKey: MessageKey } | UserStoreError;

export interface RepoTagStore {
  /** The live tags of one repository. */
  readonly listByRepo: (repoId: number) => Promise<readonly RepoTag[]>;
  /** Every live tag on every repository (for the repository views). */
  readonly listLive: () => Promise<readonly RepoTag[]>;
  /** Every record, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly RepoTag[]>;
  /** Puts a live tag on a repository; an existing live one is returned unchanged. */
  readonly add: (
    repoId: number,
    tagId: string,
    origin?: RepoTagOrigin,
  ) => Promise<Result<RepoTag, RepoTagError>>;
  /** Takes a tag off a repository (a tombstone); nothing happens when it is not on it. */
  readonly remove: (repoId: number, tagId: string) => Promise<Result<void, RepoTagError>>;
  /** Makes `tagIds` the repository's tags; returns its live tags afterwards. */
  readonly setTags: (
    repoId: number,
    tagIds: readonly string[],
  ) => Promise<Result<readonly RepoTag[], RepoTagError>>;
}

const TAG_NOT_FOUND: RepoTagError = { code: 'tag-not-found', messageKey: 'errors.tags.notFound' };

function listByRepo(db: RepoOrganizerDb, repoId: number): Promise<readonly RepoTag[]> {
  return db.repoTags.where('repoId').equals(repoId).filter(isLive).toArray();
}

type RepoTagFields = Pick<RepoTag, 'repoId' | 'tagId' | 'origin'>;

function liveRecord(
  meta: WriteMeta,
  previous: RepoTag | undefined,
  fields: RepoTagFields,
): RepoTag {
  return repoTagRecordSchema.parse({ ...fields, ...liveMeta(meta, previous) });
}

function tombstone(meta: WriteMeta, record: RepoTag): RepoTag {
  return repoTagRecordSchema.parse({ ...record, ...tombstoneMeta(meta, record) });
}

async function hasLiveTags(db: RepoOrganizerDb, tagIds: readonly string[]): Promise<boolean> {
  const tags = await db.tags.bulkGet([...tagIds]);
  return tags.every((tag) => tag !== undefined && isLive(tag));
}

function addRepoTag(
  ctx: UserStoreContext,
  fields: RepoTagFields,
): Promise<Result<RepoTag, RepoTagError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'repoTags.add', (meta) =>
    db.transaction('rw', db.tags, db.repoTags, async () => {
      if (!(await hasLiveTags(db, [fields.tagId]))) {
        return err(TAG_NOT_FOUND);
      }
      const existing = await db.repoTags.get([fields.repoId, fields.tagId]);
      if (existing !== undefined && isLive(existing)) {
        return ok(existing);
      }
      const record = liveRecord(meta, existing, fields);
      await db.repoTags.put(record);
      return ok(record);
    }),
  );
}

function removeRepoTag(
  ctx: UserStoreContext,
  repoId: number,
  tagId: string,
): Promise<Result<void, RepoTagError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'repoTags.remove', (meta) =>
    db.transaction('rw', db.repoTags, async () => {
      const existing = await db.repoTags.get([repoId, tagId]);
      if (existing !== undefined && isLive(existing)) {
        await db.repoTags.put(tombstone(meta, existing));
      }
      return ok(undefined);
    }),
  );
}

/** The writes that turn the repository's records `current` into exactly the tags `wanted`. */
function planSetTags(
  meta: WriteMeta,
  repoId: number,
  current: readonly RepoTag[],
  wanted: ReadonlySet<string>,
): readonly RepoTag[] {
  const byTag = new Map(current.map((record) => [record.tagId, record]));
  const added = [...wanted].flatMap((tagId) => {
    const existing = byTag.get(tagId);
    return existing !== undefined && isLive(existing)
      ? []
      : [liveRecord(meta, existing, { repoId, tagId, origin: 'manual' })];
  });
  const removed = current
    .filter((record) => isLive(record) && !wanted.has(record.tagId))
    .map((record) => tombstone(meta, record));
  return [...added, ...removed];
}

function setRepoTags(
  ctx: UserStoreContext,
  repoId: number,
  tagIds: readonly string[],
): Promise<Result<readonly RepoTag[], RepoTagError>> {
  const { db } = ctx;
  const wanted: ReadonlySet<string> = new Set(tagIds);
  return guardedWrite(ctx, 'repoTags.setTags', (meta) =>
    db.transaction('rw', db.tags, db.repoTags, async () => {
      if (!(await hasLiveTags(db, [...wanted]))) {
        return err(TAG_NOT_FOUND);
      }
      const current = await db.repoTags.where('repoId').equals(repoId).toArray();
      await db.repoTags.bulkPut([...planSetTags(meta, repoId, current, wanted)]);
      return ok(await listByRepo(db, repoId));
    }),
  );
}

/**
 * Moves every live tagging of `fromId` to `toId` (a merge): repositories that already have `toId`
 * keep their record, and the records of `fromId` become tombstones. Runs inside the caller's
 * transaction, which must cover `repoTags`.
 */
export async function moveTagMembers(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  fromId: string,
  toId: string,
): Promise<void> {
  const members = await db.repoTags.where('tagId').equals(fromId).filter(isLive).toArray();
  const targets = await db.repoTags.bulkGet(members.map((member) => [member.repoId, toId]));
  const moved = members.flatMap((member, index) => {
    const existing = targets[index];
    return existing !== undefined && isLive(existing)
      ? []
      : [liveRecord(meta, existing, { repoId: member.repoId, tagId: toId, origin: member.origin })];
  });
  await db.repoTags.bulkPut([...moved, ...members.map((member) => tombstone(meta, member))]);
}

/** Takes the tag `tagId` off every repository; runs inside the caller's transaction. */
export async function removeTagMembers(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  tagId: string,
): Promise<void> {
  const members = await db.repoTags.where('tagId').equals(tagId).filter(isLive).toArray();
  await db.repoTags.bulkPut(members.map((member) => tombstone(meta, member)));
}

export function createRepoTagStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): RepoTagStore {
  const ctx = userStoreContext(db, deps);
  return {
    listByRepo: (repoId) => listByRepo(db, repoId),
    listLive: () => db.repoTags.filter(isLive).toArray(),
    findAll: () => db.repoTags.toArray(),
    add: (repoId, tagId, origin = 'manual') => addRepoTag(ctx, { repoId, tagId, origin }),
    remove: (repoId, tagId) => removeRepoTag(ctx, repoId, tagId),
    setTags: (repoId, tagIds) => setRepoTags(ctx, repoId, tagIds),
  };
}
