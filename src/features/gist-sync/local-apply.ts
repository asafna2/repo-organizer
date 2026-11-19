// The local write of a Gist merge (PRD 3.7, R7, T8.06), in one stamped transaction over the user
// tables, `repos`, the Gist backups and the conflict copies. First the records a merge rule
// changed (`derived`) get stamps of this device, as ordinary changes (a repaired folder, an ended
// duplicate link, a moved tagging), so devices that repaired the same thing converge by last
// write wins. Then the user data is read again and the plan made against it (local-plan.ts);
// when it writes anything, a backup of the user data as it was comes first (gist-backups.ts).
// Deletes run before puts, tags first, so the `&normalized` index never sees one name twice.
// Every put passes its store's schema; a follow-up's notification mark after now is written as
// none (import-follow-ups.ts). The lost note texts are kept as conflict copies, and rows left
// without a source or a live save are retired (unsourced-repos.ts). A failure anywhere rolls
// everything back, the backup included.
import { retireUnsourcedRepos } from '@/features/corpus/unsourced-repos';
import { buildExportFile, readRepoRefs } from '@/features/export-import/export';
import { importedFollowUps } from '@/features/export-import/import-follow-ups';
import {
  readUserData,
  userDataTables,
  type UserDataSnapshot,
} from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FollowUp, SyncMeta } from '@/shared/db/types';
import { savedRepoRecordSchema } from '@/shared/db/user-schema';
import {
  liveMeta,
  stampedTransaction,
  tombstoneMeta,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { putGistBackup } from './gist-backups';
import { PART_SCHEMAS } from './gist-schemas';
import { readRepoRows } from './local-data';
import { planLocalWrites, planSize, type LocalPlan } from './local-plan';
import type { KeysByCollection, MergeResult } from './merge';
import type { LostNote } from './note-conflicts';
import { recordLostNotes } from './note-conflicts-store';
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

async function backUp(deps: ApplyDeps, current: UserDataSnapshot, at: string): Promise<void> {
  const file = buildExportFile(current, await readRepoRefs(deps.db, current), {
    exportedAt: at,
    appVersion: deps.appVersion,
  });
  if (!file.success) {
    throw new Error('The user data failed its schema; the sync writes nothing.');
  }
  await putGistBackup(deps.db, deps.newId(), file.data, deps.clock);
}

/** Writes the merge on this device; see the file comment. */
export function applyMerged(
  deps: ApplyDeps,
  merged: MergeResult,
  input: { readonly lost: readonly LostNote[]; readonly read: UserDataSnapshot },
): Promise<Applied> {
  const { db } = deps;
  const tables = [...userDataTables(db), db.repos, db.gistBackups, db.noteConflicts];
  return stampedTransaction(db, deps.meta, tables, async (meta) => {
    const now = deps.clock.now();
    const at = new Date(now).toISOString();
    const final = stampDerived(merged.data, merged.derived, meta);
    const current = await readUserData(db);
    const ids = [...new Set(final.savedRepos.map((record) => record.repoId))];
    const rows = await readRepoRows(db, ids);
    const plan = planLocalWrites(current, input.read, { final, removed: merged.removed }, rows);
    const written = planSize(plan);
    if (written > 0) {
      await backUp(deps, current, at);
      await writePlan(db, plan, now);
    }
    const conflicts = await recordLostNotes(db, input.lost, at, deps.newId);
    await retireUnsourcedRepos(db, at);
    return { final, written, conflicts, unnamed: plan.unnamed };
  });
}
