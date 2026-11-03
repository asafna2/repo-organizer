// The engine of undo (D21, T6.05): writes the `before` records of an entry back, inside the
// caller's read-write transaction. A user record is restored only while it still has the stamp
// the action left (updatedAt and device): otherwise a later edit, here or from another device,
// owns it and it is reported as `edited`. A restored record gets a fresh stamp, so in the Gist
// sync (P8) the undo is the newest edit; a record the action created ends as a tombstone. A tag
// or folder membership comes back only while its tag or folder is live (`depends` otherwise), so
// tags are restored first. A `repos` row gets back its corpus state only while it still has the
// state the action left; its GitHub metadata is never touched.
import type { z } from 'zod';
import { folderItemRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import { deleted } from '@/features/follow-ups/snooze';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { FolderItem, FollowUp, RepoTag, SavedRepo, SyncMeta, Tag } from '@/shared/db/types';
import type { RecordPatch, RepoStatePatch, UndoStamp } from '@/shared/db/undo-types';
import {
  repoTagRecordSchema,
  savedRepoRecordSchema,
  tagRecordSchema,
} from '@/shared/db/user-schema';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { corpusStateOf, repoIdOfPatch, sameCorpusState } from './patches';

/** `edited`: a later edit owns the record; `depends`: its tag or folder is gone. */
export type StaleReason = 'edited' | 'depends';

export interface StalePatch {
  readonly table: RecordPatch['table'];
  /** The repository of the record; null for a tag. */
  readonly repoId: number | null;
  readonly reason: StaleReason;
}

export interface InverseOutcome {
  readonly restored: number;
  readonly stale: readonly StalePatch[];
}

/** How to read and write one record of a table, with its schema and its rules. */
interface Spec<R extends SyncMeta> {
  /** The record now, by the patch's key. */
  readonly get: () => Promise<R | undefined>;
  readonly put: (record: R) => Promise<unknown>;
  readonly schema: z.ZodType<R>;
  /** The fields a tombstone keeps (a follow-up drops its reason); all of them by default. */
  readonly ended?: (record: R) => R;
  /** Whether a live record may come back: its tag or folder is live. */
  readonly canRevive?: (record: R) => Promise<boolean>;
}

function sameStamp(current: SyncMeta, after: UndoStamp): boolean {
  return current.updatedAt === after.updatedAt && current.deviceId === after.deviceId;
}

async function restoreUser<R extends SyncMeta>(
  spec: Spec<R>,
  before: R | null,
  after: UndoStamp,
  meta: WriteMeta,
): Promise<StaleReason | null> {
  const current = await spec.get();
  if (current === undefined || !sameStamp(current, after)) {
    return 'edited';
  }
  if (before !== null && isLive(before)) {
    if (spec.canRevive !== undefined && !(await spec.canRevive(before))) {
      return 'depends';
    }
    await spec.put(spec.schema.parse({ ...before, ...liveMeta(meta, current) }));
    return null;
  }
  const content = before ?? (spec.ended === undefined ? current : spec.ended(current));
  await spec.put(spec.schema.parse({ ...content, ...tombstoneMeta(meta, current) }));
  return null;
}

async function restoreRepo(
  db: RepoOrganizerDb,
  patch: RepoStatePatch,
): Promise<StaleReason | null> {
  const current = await db.repos.get(patch.key);
  if (current === undefined || !sameCorpusState(corpusStateOf(current), patch.after)) {
    return 'edited';
  }
  await db.repos.put(repoRecordSchema.parse({ ...current, ...patch.before }));
  return null;
}

function isLiveRecord(record: SyncMeta | undefined): boolean {
  return record !== undefined && isLive(record);
}

function repoTagSpec(db: RepoOrganizerDb, key: readonly [number, string]): Spec<RepoTag> {
  return {
    get: () => db.repoTags.get([key[0], key[1]]),
    put: (record) => db.repoTags.put(record),
    schema: repoTagRecordSchema,
    canRevive: async (record) => isLiveRecord(await db.tags.get(record.tagId)),
  };
}

function folderItemSpec(db: RepoOrganizerDb, key: readonly [string, number]): Spec<FolderItem> {
  return {
    get: () => db.folderItems.get([key[0], key[1]]),
    put: (record) => db.folderItems.put(record),
    schema: folderItemRecordSchema,
    canRevive: async (record) => isLiveRecord(await db.folders.get(record.folderId)),
  };
}

function followUpSpec(db: RepoOrganizerDb, key: number): Spec<FollowUp> {
  return {
    get: () => db.followUps.get(key),
    put: (record) => db.followUps.put(record),
    schema: followUpRecordSchema,
    ended: (record) => deleted(record),
  };
}

function restorePatch(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  patch: RecordPatch,
): Promise<StaleReason | null> {
  switch (patch.table) {
    case 'tags': {
      const spec: Spec<Tag> = {
        get: () => db.tags.get(patch.key),
        put: (record) => db.tags.put(record),
        schema: tagRecordSchema,
      };
      return restoreUser(spec, patch.before, patch.after, meta);
    }
    case 'repoTags':
      return restoreUser(repoTagSpec(db, patch.key), patch.before, patch.after, meta);
    case 'folderItems':
      return restoreUser(folderItemSpec(db, patch.key), patch.before, patch.after, meta);
    case 'followUps':
      return restoreUser(followUpSpec(db, patch.key), patch.before, patch.after, meta);
    case 'savedRepos': {
      const spec: Spec<SavedRepo> = {
        get: () => db.savedRepos.get(patch.key),
        put: (record) => db.savedRepos.put(record),
        schema: savedRepoRecordSchema,
      };
      return restoreUser(spec, patch.before, patch.after, meta);
    }
    case 'repos':
      return restoreRepo(db, patch);
  }
}

/** Tags first, so the memberships that need them find them live; otherwise the reverse order. */
function undoOrder(patches: readonly RecordPatch[]): readonly RecordPatch[] {
  const reversed = patches.toReversed();
  return [
    ...reversed.filter((patch) => patch.table === 'tags'),
    ...reversed.filter((patch) => patch.table !== 'tags'),
  ];
}

/** Writes the inverse of `patches`; runs inside the caller's transaction over every table. */
export async function runInverse(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  patches: readonly RecordPatch[],
): Promise<InverseOutcome> {
  let restored = 0;
  let stale: readonly StalePatch[] = [];
  for (const patch of undoOrder(patches)) {
    const reason = await restorePatch(db, meta, patch);
    if (reason === null) {
      restored += 1;
    } else {
      stale = [...stale, { table: patch.table, repoId: repoIdOfPatch(patch), reason }];
    }
  }
  return { restored, stale };
}
