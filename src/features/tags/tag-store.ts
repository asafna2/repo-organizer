// The tag vocabulary (FR-03, T3.05): one set of tags for starred, owned and saved repositories.
// `normalized` is unique among all tags, tombstones included (the Dexie index `&normalized`), so
// creating a tag with the name of a deleted one revives that record with the same id (PRD 3.4).
// A rename onto the name of another live tag is refused with a merge suggestion; a rename onto
// the name of a deleted tag revives that tag under the new spelling and merges the renamed tag
// into it, so the name stays unique without losing the repositories.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Tag, TagColor } from '@/shared/db/types';
import { tagRecordSchema } from '@/shared/db/user-schema';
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
import { moveTagMembers, removeTagMembers } from './repo-tag-store';
import { normalizeTagName, parseTagName, type TagName, type TagNameIssue } from './tag-normalize';

export type TagError =
  | {
      readonly code: 'invalid-name';
      readonly issue: TagNameIssue;
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'exists'; readonly existing: Tag; readonly messageKey: MessageKey }
  | {
      readonly code: 'merge-suggested';
      readonly source: Tag;
      readonly target: Tag;
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'same-tag'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface TagStore {
  /** Live tags, by normalized name. */
  readonly list: () => Promise<readonly Tag[]>;
  /** Every tag, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly Tag[]>;
  /** A live tag by id, or null. */
  readonly findById: (id: string) => Promise<Tag | null>;
  /** The live tag that has this name in any spelling, or null. */
  readonly findByName: (name: string) => Promise<Tag | null>;
  readonly create: (name: string, color?: TagColor | null) => Promise<Result<Tag, TagError>>;
  /** The live tag of that name, created when there is none (the picker's create-while-typing). */
  readonly ensure: (name: string) => Promise<Result<Tag, TagError>>;
  readonly rename: (id: string, name: string) => Promise<Result<Tag, TagError>>;
  readonly setColor: (id: string, color: TagColor | null) => Promise<Result<Tag, TagError>>;
  /** Moves the repositories of `sourceId` to `targetId` and deletes the source; returns the target. */
  readonly merge: (sourceId: string, targetId: string) => Promise<Result<Tag, TagError>>;
  /** Deletes a tag (a tombstone) and takes it off every repository. */
  readonly remove: (id: string) => Promise<Result<void, TagError>>;
}

const NOT_FOUND: TagError = { code: 'not-found', messageKey: 'errors.tags.notFound' };
const SAME_TAG: TagError = { code: 'same-tag', messageKey: 'errors.tags.sameTag' };

function invalidName(issue: TagNameIssue): TagError {
  const messageKey = issue === 'empty' ? 'errors.tags.empty' : 'errors.tags.tooLong';
  return { code: 'invalid-name', issue, messageKey };
}

async function liveTag(db: RepoOrganizerDb, id: string): Promise<Tag | null> {
  const tag = await db.tags.get(id);
  return tag !== undefined && isLive(tag) ? tag : null;
}

function byNormalized(db: RepoOrganizerDb, normalized: string): Promise<Tag | undefined> {
  return db.tags.where('normalized').equals(normalized).first();
}

async function putTag(db: RepoOrganizerDb, tag: Tag): Promise<Tag> {
  const valid = tagRecordSchema.parse(tag);
  await db.tags.put(valid);
  return valid;
}

async function findByName(db: RepoOrganizerDb, name: string): Promise<Tag | null> {
  const normalized = normalizeTagName(name);
  const tag = normalized === '' ? undefined : await byNormalized(db, normalized);
  return tag !== undefined && isLive(tag) ? tag : null;
}

function createTag(
  ctx: UserStoreContext,
  name: string,
  color: TagColor | null,
): Promise<Result<Tag, TagError>> {
  const parsed = parseTagName(name);
  if (!parsed.success) {
    return Promise.resolve(err(invalidName(parsed.error)));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'tags.create', (meta) =>
    db.transaction('rw', db.tags, async () => {
      const existing = await byNormalized(db, parsed.data.normalized);
      if (existing !== undefined && isLive(existing)) {
        return err({ code: 'exists', existing, messageKey: 'errors.tags.exists' });
      }
      const id = existing?.id ?? ctx.newId();
      return ok(await putTag(db, { id, ...parsed.data, color, ...liveMeta(meta, existing) }));
    }),
  );
}

async function ensureTag(ctx: UserStoreContext, name: string): Promise<Result<Tag, TagError>> {
  const created = await createTag(ctx, name, null);
  return !created.success && created.error.code === 'exists' ? ok(created.error.existing) : created;
}

/** A deleted tag holds the new name: it comes back under that spelling and takes over `tag`. */
async function takeOverTombstone(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  tag: Tag,
  holder: Tag,
  name: TagName,
): Promise<Tag> {
  const revived = await putTag(db, {
    ...holder,
    ...name,
    color: tag.color,
    ...liveMeta(meta, holder),
  });
  await putTag(db, { ...tag, ...tombstoneMeta(meta, tag) });
  await moveTagMembers(db, meta, tag.id, revived.id);
  return revived;
}

function renameTag(
  ctx: UserStoreContext,
  id: string,
  name: string,
): Promise<Result<Tag, TagError>> {
  const parsed = parseTagName(name);
  if (!parsed.success) {
    return Promise.resolve(err(invalidName(parsed.error)));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'tags.rename', (meta) =>
    db.transaction('rw', db.tags, db.repoTags, async (): Promise<Result<Tag, TagError>> => {
      const tag = await liveTag(db, id);
      if (tag === null) {
        return err(NOT_FOUND);
      }
      const holder = await byNormalized(db, parsed.data.normalized);
      if (holder === undefined || holder.id === tag.id) {
        return ok(await putTag(db, { ...tag, ...parsed.data, ...liveMeta(meta, tag) }));
      }
      if (isLive(holder)) {
        const messageKey = 'errors.tags.mergeSuggested';
        return err({ code: 'merge-suggested', source: tag, target: holder, messageKey });
      }
      return ok(await takeOverTombstone(db, meta, tag, holder, parsed.data));
    }),
  );
}

function setTagColor(
  ctx: UserStoreContext,
  id: string,
  color: TagColor | null,
): Promise<Result<Tag, TagError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'tags.setColor', (meta) =>
    db.transaction('rw', db.tags, async () => {
      const tag = await liveTag(db, id);
      return tag === null
        ? err(NOT_FOUND)
        : ok(await putTag(db, { ...tag, color, ...liveMeta(meta, tag) }));
    }),
  );
}

function mergeTags(
  ctx: UserStoreContext,
  sourceId: string,
  targetId: string,
): Promise<Result<Tag, TagError>> {
  if (sourceId === targetId) {
    return Promise.resolve(err(SAME_TAG));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'tags.merge', (meta) =>
    db.transaction('rw', db.tags, db.repoTags, async () => {
      const source = await liveTag(db, sourceId);
      const target = await liveTag(db, targetId);
      if (source === null || target === null) {
        return err(NOT_FOUND);
      }
      await putTag(db, { ...source, ...tombstoneMeta(meta, source) });
      await moveTagMembers(db, meta, source.id, target.id);
      return ok(target);
    }),
  );
}

function removeTag(ctx: UserStoreContext, id: string): Promise<Result<void, TagError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'tags.remove', (meta) =>
    db.transaction('rw', db.tags, db.repoTags, async () => {
      const tag = await liveTag(db, id);
      if (tag === null) {
        return err(NOT_FOUND);
      }
      await putTag(db, { ...tag, ...tombstoneMeta(meta, tag) });
      await removeTagMembers(db, meta, tag.id);
      return ok(undefined);
    }),
  );
}

export function createTagStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): TagStore {
  const ctx = userStoreContext(db, deps);
  return {
    list: () => db.tags.orderBy('normalized').filter(isLive).toArray(),
    findAll: () => db.tags.toArray(),
    findById: (id) => liveTag(db, id),
    findByName: (name) => findByName(db, name),
    create: (name, color = null) => createTag(ctx, name, color),
    ensure: (name) => ensureTag(ctx, name),
    rename: (id, name) => renameTag(ctx, id, name),
    setColor: (id, color) => setTagColor(ctx, id, color),
    merge: (sourceId, targetId) => mergeTags(ctx, sourceId, targetId),
    remove: (id) => removeTag(ctx, id),
  };
}
