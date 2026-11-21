// The import and its undo (FR-05, T3.12, T3.21, T4.09). An import runs in one Dexie transaction
// over the user tables, the backups and the corpus: it backs up the user data as it is (a whole
// export file; the newest three are kept), then writes the plan of import-preview.ts, merge or
// replace, and last the folders a merge's tree repair changed, stamped as changes of this device.
// A failure anywhere rolls back everything, the backup included, so a failed import changes
// nothing. Undo restores a backup the same way, as a replace, after checking the stored file
// again. Callers parse the file first (export-file-schema.ts): a refused file never gets here.
// Both end saved states without the saved store, so both retire, in their transaction, the rows
// left with no source and no live save (review H1, corpus/unsourced-repos.ts). A merge first
// removes the tags its plan merged away, and the tag ids it rewrites, so the `&normalized` index
// never sees one name twice in between; it writes the records a merge rule changed and then the
// repaired folders last, stamped as changes of this device, in the stamped transaction of
// sync-meta.ts (reviews M1, M2, M4).
import { retireUnsourcedRepos } from '@/features/corpus/unsourced-repos';
import { folderRecordSchema } from '@/features/folders/folder-schema';
import { linkRecordSchema } from '@/features/links/link-schema';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Folder, SyncMeta } from '@/shared/db/types';
import { repoTagRecordSchema, tagRecordSchema } from '@/shared/db/user-schema';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import {
  createSyncMetaSource,
  getSyncMeta,
  liveMeta,
  stampedTransaction,
  tombstoneMeta,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { putBackup } from './backup-store';
import { validateExportFile, type ParsedExportFile } from './export-file-schema';
import { buildExportFile, readRepoRefs } from './export';
import { BACKUP_NOT_FOUND, IMPORT_STORAGE_ERROR, type ImportError } from './import-errors';
import { importedFollowUps } from './import-follow-ups';
import {
  planImport,
  readKnownRepoIds,
  type ImportMode,
  type ImportPlan,
  type ImportPreview,
  type ImportRestamp,
} from './import-preview';
import { readUserData, userDataTables, type UserDataSnapshot } from './user-data-snapshot';

export interface ImportOptions {
  /** The extension version, written into the backup file. */
  readonly appVersion: string;
  readonly clock?: Clock;
  /** Backup ids; `crypto.randomUUID()` by default. */
  readonly newId?: () => string;
  readonly logger?: Logger;
  /**
   * Stamps for the records a merge rule changes and the folders a merge repairs: the context's
   * source (`getSyncMeta`) for the shared database by default, else one on `clock`.
   */
  readonly meta?: SyncMetaSource;
}

export interface ImportOutcome {
  /** The backup taken before the import: pass it to `undoImport`. */
  readonly backupId: string;
  /** What the import did. */
  readonly preview: ImportPreview;
}

async function writeRecords(db: RepoOrganizerDb, records: UserDataSnapshot): Promise<void> {
  await db.tags.bulkPut([...records.tags]);
  await db.repoTags.bulkPut([...records.repoTags]);
  await db.notes.bulkPut([...records.notes]);
  await db.followUps.bulkPut([...records.followUps]);
  await db.folders.bulkPut([...records.folders]);
  await db.folderItems.bulkPut([...records.folderItems]);
  await db.links.bulkPut([...records.links]);
  await db.savedRepos.bulkPut([...records.savedRepos]);
  await db.importBatches.bulkPut([...records.importBatches]);
}

async function clearUserData(db: RepoOrganizerDb): Promise<void> {
  await Promise.all(userDataTables(db).map((table) => table.clear()));
}

/** The records a merge rule changed, stamped as changes of this device and checked again. */
async function writeRestamped(
  db: RepoOrganizerDb,
  restamp: ImportRestamp,
  meta: WriteMeta,
): Promise<void> {
  const live = <T extends SyncMeta>(record: T): T => ({ ...record, ...liveMeta(meta, record) });
  const ended = <T extends SyncMeta>(record: T): T => ({
    ...record,
    ...tombstoneMeta(meta, record),
  });
  await db.tags.bulkPut(restamp.liveTags.map((tag) => tagRecordSchema.parse(live(tag))));
  const taggings = [...restamp.liveRepoTags.map(live), ...restamp.endedRepoTags.map(ended)];
  await db.repoTags.bulkPut(taggings.map((record) => repoTagRecordSchema.parse(record)));
  await db.links.bulkPut(restamp.endedLinks.map((link) => linkRecordSchema.parse(ended(link))));
}

/** The folders a merge's tree repair changed, as ordinary stamped updates of this device. */
async function writeRepaired(
  db: RepoOrganizerDb,
  repaired: readonly Folder[],
  meta: WriteMeta,
): Promise<void> {
  await db.folders.bulkPut(
    repaired.map((folder) => folderRecordSchema.parse({ ...folder, ...liveMeta(meta, folder) })),
  );
}

/** Writes the plan; a follow-up's notification mark after `now` is written as none (review M1). */
async function writePlan(
  db: RepoOrganizerDb,
  plan: ImportPlan,
  meta: WriteMeta,
  now: number,
): Promise<void> {
  if (plan.clearFirst) {
    await clearUserData(db);
  }
  const rewritten = [...plan.writes.tags, ...plan.restamp.liveTags].map((tag) => tag.id);
  await db.tags.bulkDelete([...plan.removals.tags, ...rewritten]);
  await db.repoTags.bulkDelete(plan.removals.repoTags.map(([repoId, tagId]) => [repoId, tagId]));
  await writeRecords(db, {
    ...plan.writes,
    followUps: importedFollowUps(plan.writes.followUps, now),
  });
  await writeRestamped(db, plan.restamp, meta);
  await writeRepaired(db, plan.repaired, meta);
}

function syncMetaOf(db: RepoOrganizerDb, options: ImportOptions): SyncMetaSource {
  if (options.meta !== undefined) {
    return options.meta;
  }
  if (db === getDb()) {
    return getSyncMeta();
  }
  return createSyncMetaSource(db, options.clock === undefined ? {} : { clock: options.clock });
}

/** Imports a parsed file: backup first, then the plan, all in one transaction. */
export async function importUserData(
  db: RepoOrganizerDb,
  parsed: ParsedExportFile,
  mode: ImportMode,
  options: ImportOptions,
): Promise<Result<ImportOutcome, ImportError>> {
  const clock = options.clock ?? systemClock;
  const newId = options.newId ?? (() => crypto.randomUUID());
  const meta = { exportedAt: new Date(clock.now()).toISOString(), appVersion: options.appVersion };
  const tables = [...userDataTables(db), db.backups, db.repos];
  try {
    return await stampedTransaction(
      db,
      syncMetaOf(db, options),
      tables,
      async (writeMeta): Promise<Result<ImportOutcome, ImportError>> => {
        const current = await readUserData(db);
        const backupFile = buildExportFile(current, await readRepoRefs(db, current), meta);
        if (!backupFile.success) {
          return err(IMPORT_STORAGE_ERROR);
        }
        const backup = await putBackup(
          db,
          { id: newId(), reason: 'import', file: backupFile.data },
          clock,
        );
        const plan = planImport(current, await readKnownRepoIds(db), parsed, mode);
        await writePlan(db, plan, writeMeta, clock.now());
        await retireUnsourcedRepos(db, meta.exportedAt);
        return ok({ backupId: backup.id, preview: plan.preview });
      },
    );
  } catch {
    (options.logger ?? sharedLogger).warn('An import failed and was rolled back.', { mode });
    return err(IMPORT_STORAGE_ERROR);
  }
}

/**
 * Replaces the user data with a stored export file, after checking it again; run it inside a
 * transaction over the user tables and `repos`. Undo of an import, and the restore of a sync
 * backup (gist-sync/gist-restore.ts), both go through here.
 */
export async function restoreStoredFile(
  db: RepoOrganizerDb,
  file: unknown,
  at: string,
): Promise<Result<void, ImportError>> {
  const parsed = validateExportFile(file);
  if (!parsed.success) {
    return parsed;
  }
  await clearUserData(db);
  await writeRecords(db, parsed.data.file);
  await retireUnsourcedRepos(db, at);
  return ok(undefined);
}

/** Restores the user data of a backup (undo of the import that took it). */
export async function undoImport(
  db: RepoOrganizerDb,
  backupId: string,
  options: Pick<ImportOptions, 'logger' | 'clock'> = {},
): Promise<Result<void, ImportError>> {
  const at = new Date((options.clock ?? systemClock).now()).toISOString();
  try {
    return await db.transaction(
      'rw',
      [...userDataTables(db), db.backups, db.repos],
      async (): Promise<Result<void, ImportError>> => {
        const backup = await db.backups.get(backupId);
        if (backup === undefined) {
          return err(BACKUP_NOT_FOUND);
        }
        return restoreStoredFile(db, backup.file, at);
      },
    );
  } catch {
    (options.logger ?? sharedLogger).warn('Undo of an import failed and was rolled back.');
    return err(IMPORT_STORAGE_ERROR);
  }
}
