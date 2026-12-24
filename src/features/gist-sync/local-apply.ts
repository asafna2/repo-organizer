// The local write of a Gist merge (PRD 3.7, R7, T8.06), in one stamped transaction over the user
// tables, `repos`, the Gist backups and the conflict copies. First the records a merge rule
// changed (`derived`) get stamps of this device, as ordinary changes (a repaired folder, an ended
// duplicate link, a moved tagging), so devices that repaired the same thing converge by last
// write wins. Then the user data is read again and the plan made against it (local-plan.ts);
// when it writes anything, a backup of the user data as it was comes first (gist-backups.ts),
// unless the device holds no user data of its own (D62).
// Deletes run before puts, tags first, so the `&normalized` index never sees one name twice.
// Every put passes its store's schema; a follow-up's notification mark after now is written as
// none (import-follow-ups.ts). The lost note texts are kept as conflict copies, and rows left
// without a source or a live save are retired (unsourced-repos.ts). A failure anywhere rolls
// everything back, the backup included.
import { retireUnsourcedRepos } from '@/features/corpus/unsourced-repos';

import { importedFollowUps } from '@/features/export-import/import-follow-ups';
import {
  readUserData,
  userDataTables,
  type UserDataSnapshot,
} from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteBase } from '@/shared/db/gist-types';
import type { FollowUp, SyncMeta } from '@/shared/db/types';
import { noteRecordSchema, savedRepoRecordSchema } from '@/shared/db/user-schema';
import {
  liveMeta,
  stampedTransaction,
  tombstoneMeta,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { backUpUserData } from './gist-backups';
import { hasLiveUserData } from './live-user-data';
import { newerRecord } from './lww';
import { PART_SCHEMAS } from './gist-schemas';
import { readRepoRows } from './local-data';
import { planLocalWrites, planSize, type LocalPlan } from './local-plan';
import type { KeysByCollection, MergeResult } from './merge';
import { hashOf, type LostNote } from './note-vectors';
import { recordLostNotes } from './note-conflicts-store';
import { MassDeletionStop, findMassDeletion } from './mass-delete';
import {
  KEY_OF,
  SYNC_COLLECTIONS,
  sortSyncData,
  type SyncCollection,
  type SyncData,
} from './sync-data';

export interface ApplyDeps {
  readonly db: RepoOrganizerDb;
  readonly meta: SyncMetaSource;
  readonly clock: Clock;
  readonly appVersion: string;
  readonly newId: () => string;
}

export interface Applied {
  /** The merged data with this device's stamps on the derived records: what the push sends. */
  readonly final: SyncData;
  readonly written: number;
  readonly conflicts: number;
  readonly unnamed: number;
}

type AnyRecord = SyncMeta & Readonly<Record<string, unknown>>;

function stamped(record: AnyRecord, meta: WriteMeta): AnyRecord {
  if (record.deletedAt === null) {
    return { ...record, ...liveMeta(meta, record) };
  }
  // No merge rule changes a note, so a derived tombstone never has text to clear.
  return { ...record, ...tombstoneMeta(meta, record) };
}

/** The data with a fresh stamp of this device on every derived record. */
export function stampDerived(data: SyncData, derived: KeysByCollection, meta: WriteMeta): SyncData {
  const changed = Object.fromEntries(
    SYNC_COLLECTIONS.map((collection) => {
      const keys: ReadonlySet<string> = new Set(derived[collection]);
      const records = data[collection] as unknown as readonly AnyRecord[];
      return [
        collection,
        records.map((record) =>
          keys.has(KEY_OF[collection](record)) ? stamped(record, meta) : record,
        ),
      ];
    }),
  );
  return sortSyncData({ ...data, ...changed });
}

/** The Dexie key of a record of `collection`. */
function dexieKey(collection: SyncCollection, record: AnyRecord): unknown {
  switch (collection) {
    case 'repoTags':
      return [record.repoId, record.tagId];
    case 'folderItems':
      return [record.folderId, record.repoId];
    case 'notes':
    case 'followUps':
    case 'savedRepos':
      return record.repoId;
    default:
      return record.id;
  }
}

function checked(collection: SyncCollection, record: AnyRecord): unknown {
  // Notes are stored without their vector (R3-5): the store's schema, not the gist's.
  if (collection === 'notes') {
    return noteRecordSchema.parse(record);
  }
  return collection === 'savedRepos'
    ? savedRepoRecordSchema.parse(record)
    : PART_SCHEMAS[collection].parse(record);
}

async function writePlan(db: RepoOrganizerDb, plan: LocalPlan, now: number): Promise<void> {
  for (const collection of SYNC_COLLECTIONS) {
    const keys = plan.deletes[collection].map((record) => dexieKey(collection, record));
    await db.table(collection).bulkDelete(keys as never[]);
  }
  for (const collection of SYNC_COLLECTIONS) {
    const records = plan.puts[collection].map((record) => checked(collection, record));
    const puts =
      collection === 'followUps' ? importedFollowUps(records as readonly FollowUp[], now) : records;
    await db.table(collection).bulkPut([...puts]);
  }
}

/**
 * Code review M4: for a key whose local record changed during the sync, the push sends the newer
 * of that record and the merged one, not a rule's restamped version that would undo the edit.
 * Saved repositories are left out: the local record carries a name the gist may not (no `repos`
 * row says the repository is public). So are notes (third fix round): the decided note goes out
 * with its vector, and the edit, whose row stays as it was, goes out with the next run
 * (note-vectors.ts).
 */
const UNTOUCHED_COLLECTIONS: ReadonlySet<SyncCollection> = new Set(['savedRepos', 'notes']);

/**
 * Keeps the row of each decided note this device now stores as decided (re-review 2 H-2): a note
 * edited while the sync ran keeps its old row, so the next run counts the edit against what this
 * device had, not against a text it never saw.
 */
async function keepNoteRows(db: RepoOrganizerDb, rows: readonly NoteBase[]): Promise<void> {
  const stored = await db.notes.bulkGet(rows.map((row) => row.repoId));
  const kept = rows.filter((row, index) => {
    const note = stored[index];
    return note !== undefined && hashOf(note) === row.textHash;
  });
  await db.gistNoteBases.bulkPut([...kept]);
}

export interface TouchedInput {
  readonly final: SyncData;
  readonly merged: SyncData;
  readonly current: UserDataSnapshot;
  readonly read: UserDataSnapshot;
  readonly touched: LocalPlan['touched'];
}

function byKey(collection: SyncCollection, records: unknown): ReadonlyMap<string, AnyRecord> {
  const keyOf = KEY_OF[collection];
  return new Map((records as readonly AnyRecord[]).map((r) => [keyOf(r), r]));
}

/** Exported for its tests: the version of each touched record the push sends (code review M4). */
export function withTouched(input: TouchedInput): SyncData {
  const collections = SYNC_COLLECTIONS.filter((c) => !UNTOUCHED_COLLECTIONS.has(c));
  const changed = Object.fromEntries(
    collections.map((collection) => {
      const keyOf = KEY_OF[collection];
      const keys = input.touched[collection];
      const now = byKey(collection, input.current[collection]);
      const before = byKey(collection, input.merged[collection]);
      const records = (input.final[collection] as unknown as readonly AnyRecord[]).map((record) => {
        const key = keyOf(record);
        const local = now.get(key);
        const pre = before.get(key) ?? record;
        return keys.has(key) && local !== undefined ? newerRecord(local, pre) : record;
      });
      return [collection, records];
    }),
  );
  return sortSyncData({ ...input.final, ...changed });
}

export interface ApplyInput {
  readonly lost: readonly LostNote[];
  /** The note rows of the decision, kept for the notes stored as decided (note-rows.ts). */
  readonly rows: readonly NoteBase[];
  /** Repositories whose note waits: left as it is here (re-review 2 M-2). */
  readonly waiting: readonly number[];
  /** The local records the merge read. */
  readonly read: UserDataSnapshot;
  readonly deviceId: string;
  /** Takes a rolling backup before writing (code review M6: at most one a run). */
  readonly backup: boolean;
  /** The pulled meta file's write id: the deletion guard binds its finding to it. */
  readonly pulledWriteId: string;
  /** The token of the deletion the user confirmed for this run, if any. */
  readonly allowToken: string | null;
}

/**
 * The stop before anything is written (it rolls the transaction back): the deletion guard
 * (mass-delete.ts). A conflict copy that would not fit never stops the run: its note waits, left
 * as it is here and in the gist (re-review 2 M-2, note-vectors.ts).
 */
function checkStop(current: UserDataSnapshot, plan: LocalPlan, input: ApplyInput): void {
  const found = findMassDeletion(current, plan, input.pulledWriteId);
  if (found !== null && found.token !== input.allowToken) {
    throw new MassDeletionStop(found);
  }
}

/** Writes the merge on this device; see the file comment. */
export function applyMerged(
  deps: ApplyDeps,
  merged: MergeResult,
  input: ApplyInput,
): Promise<Applied> {
  const { db } = deps;
  const tables = [...userDataTables(db), db.repos, db.gistBackups, db.noteConflicts];
  return stampedTransaction(db, deps.meta, [...tables, db.gistNoteBases], async (meta) => {
    const now = deps.clock.now();
    const at = new Date(now).toISOString();
    const stampedFinal = stampDerived(merged.data, merged.derived, meta);
    const current = await readUserData(db);
    const ids = [...new Set(stampedFinal.savedRepos.map((record) => record.repoId))];
    const context = {
      rows: await readRepoRows(db, ids),
      deviceId: input.deviceId,
      now,
      waitingNotes: new Set(input.waiting.map(String)),
    };
    const plan = planLocalWrites(
      current,
      input.read,
      { final: stampedFinal, removed: merged.removed },
      context,
    );
    checkStop(current, plan, input);
    const written = planSize(plan);
    if (written > 0) {
      // D62: a device without user data of its own has nothing to back up; restored, such a
      // backup would end all the sync brings in now.
      if (input.backup && hasLiveUserData(current)) {
        await backUpUserData(deps, current, { at, pinned: false });
      }
      await writePlan(db, plan, now);
    }
    const conflicts = await recordLostNotes(db, input.lost, at, deps.newId);
    await keepNoteRows(db, input.rows);
    await retireUnsourcedRepos(db, at);
    const final = withTouched({
      final: stampedFinal,
      merged: merged.data,
      current,
      read: input.read,
      touched: plan.touched,
    });
    return { final, written, conflicts, unnamed: plan.unnamed };
  });
}
