// The engine of undo (D21, T6.05): writes the `before` records of an entry back, inside the
// caller's read-write transaction. A user record is restored only while it still has the stamp
// the action left (updatedAt and device): otherwise a later edit, here or from another device,
// owns it and it is reported as `edited`. A restored record gets a fresh stamp, so in the Gist
// sync (P8) the undo is the newest edit; a record the action created ends as a tombstone. A tag
// or folder membership comes back only while its tag or folder is live (`depends` otherwise). A
// `repos` row gets back its corpus state only while it still has the state the action left; its
// GitHub metadata is never touched. Review M3 and M4: the records are read in bulk
// (inverse-state.ts), the decision is pure (so `inspect` makes it read-only and says exactly
// what the undo would do), and each table is written in bulk. The order: tags the action deleted
// come back first, so their memberships find them live; then the other records, newest first;
// and last the tags the action created or revived, each ended only when no live membership of
// it is left (a later edit still uses it otherwise: `depends`).
import type { z } from 'zod';
import { folderItemRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import { deleted } from '@/features/follow-ups/snooze';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { Repo, SyncMeta } from '@/shared/db/types';
import type {
  RecordPatch,
  RepoCorpusState,
  UndoStamp,
  UserRecordPatch,
} from '@/shared/db/undo-types';
import {
  repoTagRecordSchema,
  savedRepoRecordSchema,
  tagRecordSchema,
} from '@/shared/db/user-schema';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { endsTag, loadInverseState, pairKey, type InverseState } from './inverse-state';
import { corpusStateOf, repoIdOfPatch, sameCorpusState } from './patches';

/** `edited`: a later edit owns the record; `depends`: its tag or folder is gone, or still used. */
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

type UserTable = UserRecordPatch['table'];

/** A record to write back: `content` with a live or a tombstone stamp after `current`'s. */
interface UserWrite {
  readonly table: UserTable;
  readonly current: SyncMeta;
  readonly content: SyncMeta;
  readonly live: boolean;
}

interface RepoWrite {
  readonly table: 'repos';
  readonly current: Repo;
  readonly before: RepoCorpusState;
}

type PlannedWrite = UserWrite | RepoWrite;

interface Decision {
  readonly patch: RecordPatch;
  readonly write: PlannedWrite | null;
  readonly reason: StaleReason | null;
}

interface InversePlan {
  readonly writes: readonly PlannedWrite[];
  readonly stale: readonly StalePatch[];
}

function sameStamp(current: SyncMeta, after: UndoStamp): boolean {
  return current.updatedAt === after.updatedAt && current.deviceId === after.deviceId;
}

function stale(patch: RecordPatch, reason: StaleReason): Decision {
  return { patch, write: null, reason };
}

/** The current record of a user patch, from the state. */
function currentOf(state: InverseState, patch: UserRecordPatch) {
  switch (patch.table) {
    case 'tags':
      return state.tags.get(patch.key);
    case 'repoTags':
      return state.repoTags.get(pairKey(patch.key[0], patch.key[1]));
    case 'folderItems':
      return state.folderItems.get(pairKey(patch.key[0], patch.key[1]));
    case 'followUps':
      return state.followUps.get(patch.key);
    case 'savedRepos':
      return state.savedRepos.get(patch.key);
  }
}

/** Whether a membership `before` may come back: its tag or folder is live after the revivals. */
function canRevive(
  state: InverseState,
  revived: ReadonlySet<string>,
  patch: UserRecordPatch,
): boolean {
  if (patch.table === 'repoTags') {
    const tag = state.tags.get(patch.key[1]);
    return revived.has(patch.key[1]) || (tag !== undefined && isLive(tag));
  }
  if (patch.table === 'folderItems') {
    const folder = state.folders.get(patch.key[0]);
    return folder !== undefined && isLive(folder);
  }
  return true;
}

function decideUser(
  state: InverseState,
  revived: ReadonlySet<string>,
  patch: UserRecordPatch,
): Decision {
  const current = currentOf(state, patch);
  if (current === undefined || !sameStamp(current, patch.after)) {
    return stale(patch, 'edited');
  }
  const { before } = patch;
  if (before !== null && isLive(before)) {
    return canRevive(state, revived, patch)
      ? { patch, write: { table: patch.table, current, content: before, live: true }, reason: null }
      : stale(patch, 'depends');
  }
  const content = before ?? endedContent(state, patch) ?? current;
  return { patch, write: { table: patch.table, current, content, live: false }, reason: null };
}

/** What a tombstone of a record the action created keeps: a follow-up drops its reason. */
function endedContent(state: InverseState, patch: UserRecordPatch): SyncMeta | undefined {
  if (patch.table !== 'followUps') {
    return undefined;
  }
  const current = state.followUps.get(patch.key);
  return current === undefined ? undefined : deleted(current);
}

function decideRepo(
  state: InverseState,
  patch: Extract<RecordPatch, { table: 'repos' }>,
): Decision {
  const current = state.repos.get(patch.key);
  if (current === undefined || !sameCorpusState(corpusStateOf(current), patch.after)) {
    return stale(patch, 'edited');
  }
  return { patch, write: { table: 'repos', current, before: patch.before }, reason: null };
}

function decide(state: InverseState, revived: ReadonlySet<string>, patch: RecordPatch): Decision {
  return patch.table === 'repos' ? decideRepo(state, patch) : decideUser(state, revived, patch);
}

/** Live memberships of `tagId` once the decided writes are done. */
function liveMembersAfter(
  state: InverseState,
  membersAfter: ReadonlyMap<string, boolean>,
  tagId: string,
): number {
  return (state.members.get(tagId) ?? []).filter(
    (member) => membersAfter.get(pairKey(member.repoId, member.tagId)) ?? isLive(member),
  ).length;
}

function membershipsAfter(decisions: readonly Decision[]): ReadonlyMap<string, boolean> {
  return new Map(
    decisions.flatMap(({ patch, write }) =>
      patch.table === 'repoTags' && write !== null && write.table === 'repoTags'
        ? [[pairKey(patch.key[0], patch.key[1]), write.live] as const]
        : [],
    ),
  );
}

/** The decisions of `patches`, in the order of the file comment; pure. */
function planInverse(state: InverseState, patches: readonly RecordPatch[]): InversePlan {
  const revivals = patches.filter((patch) => patch.table === 'tags' && !endsTag(patch));
  const endings = patches.filter((patch) => patch.table === 'tags' && endsTag(patch));
  const others = patches.filter((patch) => patch.table !== 'tags').toReversed();
  const revivalDecisions = revivals.map((patch) => decide(state, new Set(), patch));
  const revived = new Set(
    revivalDecisions.flatMap(({ patch, write }) =>
      patch.table === 'tags' && write !== null ? [patch.key] : [],
    ),
  );
  const otherDecisions = others.map((patch) => decide(state, revived, patch));
  const membersAfter = membershipsAfter(otherDecisions);
  const endingDecisions = endings.map((patch) =>
    patch.table === 'tags' && liveMembersAfter(state, membersAfter, patch.key) > 0
      ? stale(patch, 'depends')
      : decide(state, revived, patch),
  );
  const decisions = [...revivalDecisions, ...otherDecisions, ...endingDecisions];
  return {
    writes: decisions.flatMap(({ write }) => (write === null ? [] : [write])),
    stale: decisions.flatMap(({ patch, reason }) =>
      reason === null ? [] : [{ table: patch.table, repoId: repoIdOfPatch(patch), reason }],
    ),
  };
}

const SCHEMAS: Readonly<Record<UserTable, z.ZodType<SyncMeta>>> = {
  tags: tagRecordSchema,
  repoTags: repoTagRecordSchema,
  folderItems: folderItemRecordSchema,
  followUps: followUpRecordSchema,
  savedRepos: savedRepoRecordSchema,
};

function stamped(meta: WriteMeta, write: UserWrite): SyncMeta {
  const sync = write.live ? liveMeta(meta, write.current) : tombstoneMeta(meta, write.current);
  return SCHEMAS[write.table].parse({ ...write.content, ...sync });
}

function restoredRow(write: RepoWrite): Repo {
  const { sources, starredAt, status, goneAt } = write.before;
  return repoRecordSchema.parse({ ...write.current, sources, starredAt, status, goneAt });
}

/** Writes the plan, one bulk put a table, inside the caller's read-write transaction. */
async function writeInverse(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  writes: readonly PlannedWrite[],
): Promise<void> {
  const userWrites = writes.filter((write): write is UserWrite => write.table !== 'repos');
  const byTable = Map.groupBy(userWrites, (write) => write.table);
  for (const [table, group] of byTable) {
    await db.table(table).bulkPut(group.map((write) => stamped(meta, write)));
  }
  const rows = writes.filter((write): write is RepoWrite => write.table === 'repos');
  if (rows.length > 0) {
    await db.repos.bulkPut(rows.map(restoredRow));
  }
}

/** What undoing `patches` would do now, without writing; inside any transaction. */
export async function inspectInverse(
  db: RepoOrganizerDb,
  patches: readonly RecordPatch[],
): Promise<InverseOutcome> {
  const plan = planInverse(await loadInverseState(db, patches), patches);
  return { restored: plan.writes.length, stale: plan.stale };
}

/** The outcome of each group of patches, decided over one state (an unstar: one per repository). */
export async function inspectGroups(
  db: RepoOrganizerDb,
  groups: readonly (readonly RecordPatch[])[],
): Promise<readonly InverseOutcome[]> {
  const state = await loadInverseState(db, groups.flat());
  return groups.map((patches) => {
    const plan = planInverse(state, patches);
    return { restored: plan.writes.length, stale: plan.stale };
  });
}

/** Writes the inverse of `patches`; runs inside the caller's transaction over every table. */
export async function runInverse(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  patches: readonly RecordPatch[],
): Promise<InverseOutcome> {
  const plan = planInverse(await loadInverseState(db, patches), patches);
  await writeInverse(db, meta, plan.writes);
  return { restored: plan.writes.length, stale: plan.stale };
}
