// Deleting and merging tags through the undo log (T6.06). The tag store keeps doing the work
// (tag-store.ts: tombstones, members moved or ended); this wrapper runs it inside one transaction
// that first reads the records the operation can touch (the tags, and every tagging of them),
// then reads them again and records each one whose stamp changed, with its before image, as an
// undo entry. So deleting a tag that is in use can be undone: the tag and its repositories come
// back. The store and the wrapper share one SyncMetaSource, so their stamps keep increasing
// together.
import { createTagStore, type TagError } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RepoTag, Tag } from '@/shared/db/types';
import type { RecordPatch, UndoLabel } from '@/shared/db/undo-types';
import { guardedWrite, userStoreContext, type UserStoreContext } from '@/shared/db/user-store';
import { ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { repoIdsOfPatches, stampOf } from './patches';
import { recordUndoEntry, type UndoLogDeps } from './undo-log';

export interface TagActionOutcome {
  /** The undo entry; null when nothing changed. */
  readonly entryId: string | null;
  /** A merge: the tag the source went into. */
  readonly tag?: Tag;
}

export interface TagActions {
  /** Deletes a tag (a tombstone) and takes it off every repository, undoably. */
  readonly remove: (tagId: string) => Promise<Result<TagActionOutcome, TagError>>;
  /** Moves the repositories of `sourceId` to `targetId` and deletes the source, undoably. */
  readonly merge: (
    sourceId: string,
    targetId: string,
  ) => Promise<Result<TagActionOutcome, TagError>>;
}

interface TagRecords {
  readonly tags: readonly Tag[];
  readonly repoTags: readonly RepoTag[];
}

async function readTagRecords(db: RepoOrganizerDb, ids: readonly string[]): Promise<TagRecords> {
  const tags = await db.tags.bulkGet([...ids]);
  return {
    tags: tags.flatMap((tag) => (tag === undefined ? [] : [tag])),
    repoTags: await db.repoTags
      .where('tagId')
      .anyOf([...ids])
      .toArray(),
  };
}

function changed<T extends { readonly updatedAt: string; readonly deviceId: string }>(
  before: ReadonlyMap<string, T>,
  after: readonly T[],
  keyOf: (record: T) => string,
): readonly { readonly before: T | null; readonly after: T }[] {
  return after.flatMap((record) => {
    const previous = before.get(keyOf(record)) ?? null;
    const same =
      previous !== null &&
      previous.updatedAt === record.updatedAt &&
      previous.deviceId === record.deviceId;
    return same ? [] : [{ before: previous, after: record }];
  });
}

const repoTagKey = (record: RepoTag) => `${String(record.repoId)}\u0000${record.tagId}`;

/** The patches of every record whose stamp changed between the two reads. */
function diffPatches(before: TagRecords, after: TagRecords): readonly RecordPatch[] {
  const tags = changed(new Map(before.tags.map((tag) => [tag.id, tag])), after.tags, (t) => t.id);
  const repoTags = changed(
    new Map(before.repoTags.map((record) => [repoTagKey(record), record])),
    after.repoTags,
    repoTagKey,
  );
  return [
    ...tags.map((entry) => ({
      table: 'tags' as const,
      key: entry.after.id,
      before: entry.before,
      after: stampOf(entry.after),
    })),
    ...repoTags.map((entry) => ({
      table: 'repoTags' as const,
      key: [entry.after.repoId, entry.after.tagId] as const,
      before: entry.before,
      after: stampOf(entry.after),
    })),
  ];
}

interface Recorded {
  readonly ids: readonly string[];
  readonly label: (before: TagRecords, patches: readonly RecordPatch[]) => UndoLabel;
}

interface RecordedOutcome<T> {
  readonly entryId: string | null;
  readonly data: T;
}

function recorded<T>(
  ctx: UserStoreContext,
  clock: Clock,
  spec: Recorded,
  run: () => Promise<Result<T, TagError>>,
): Promise<Result<RecordedOutcome<T>, TagError>> {
  const { db } = ctx;
  return guardedWrite(
    ctx,
    'tags.recorded',
    async (): Promise<Result<RecordedOutcome<T>, TagError>> => {
      const before = await readTagRecords(db, spec.ids);
      const result = await run();
      if (!result.success) {
        return result;
      }
      const patches = diffPatches(before, await readTagRecords(db, spec.ids));
      if (patches.length === 0) {
        return ok({ entryId: null, data: result.data });
      }
      const entry = { id: ctx.newId(), label: spec.label(before, patches), inverse: patches };
      await recordUndoEntry(db, { ...entry, restar: [] }, clock.now());
      return ok({ entryId: entry.id, data: result.data });
    },
  );
}

function nameOf(records: TagRecords, id: string): string | null {
  return records.tags.find((tag) => tag.id === id)?.name ?? null;
}

export function createTagActions(db: RepoOrganizerDb, deps: UndoLogDeps = {}): TagActions {
  const ctx = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  const store = createTagStore(db, { meta: ctx.meta, newId: ctx.newId, logger: ctx.log });
  const count = (patches: readonly RecordPatch[]) => repoIdsOfPatches(patches).length;
  return {
    remove: async (tagId) => {
      const label = (before: TagRecords, patches: readonly RecordPatch[]): UndoLabel => ({
        action: 'deleteTag',
        count: count(patches),
        name: nameOf(before, tagId),
        target: null,
      });
      const result = await recorded(ctx, clock, { ids: [tagId], label }, () => store.remove(tagId));
      return result.success ? ok({ entryId: result.data.entryId }) : result;
    },
    merge: async (sourceId, targetId) => {
      const label = (before: TagRecords, patches: readonly RecordPatch[]): UndoLabel => ({
        action: 'mergeTag',
        count: count(patches),
        name: nameOf(before, sourceId),
        target: nameOf(before, targetId),
      });
      const spec = { ids: [sourceId, targetId], label };
      const result = await recorded(ctx, clock, spec, () => store.merge(sourceId, targetId));
      return result.success ? ok({ entryId: result.data.entryId, tag: result.data.data }) : result;
    },
  };
}
