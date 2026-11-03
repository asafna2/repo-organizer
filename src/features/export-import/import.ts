// The import and its undo (FR-05, T3.12, T3.21, T4.09). An import runs in one Dexie transaction
// over the user tables, the backups and the corpus: it backs up the user data as it is (a whole
// export file; the newest three are kept), then writes the plan of import-preview.ts, merge or
// replace, and last the folders a merge's tree repair changed, stamped as changes of this device.
// A failure anywhere rolls back everything, the backup included, so a failed import changes
// nothing. Undo restores a backup the same way, as a replace, after checking the stored file
// again. Callers parse the file first (export-file-schema.ts): a refused file never gets here.
import { folderRecordSchema } from '@/features/folders/folder-schema';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import {
  createSyncMetaSource,
  liveMeta,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { putBackup } from './backup-store';
import { validateExportFile, type ParsedExportFile } from './export-file-schema';
import { buildExportFile, readRepoRefs } from './export';
import { BACKUP_NOT_FOUND, IMPORT_STORAGE_ERROR, type ImportError } from './import-errors';
import {
  planImport,
  readKnownRepoIds,
  type ImportMode,
  type ImportPlan,
  type ImportPreview,
} from './import-preview';
import { readUserData, userDataTables, type UserDataSnapshot } from './user-data-snapshot';

export interface ImportOptions {
  /** The extension version, written into the backup file. */
  readonly appVersion: string;
  readonly clock?: Clock;
  /** Backup ids; `crypto.randomUUID()` by default. */
  readonly newId?: () => string;
  readonly logger?: Logger;
  /** Stamps for the folders a merge repairs; one on `clock` and the stored device id by default. */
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

/** The plan's records, then its tree repairs as ordinary stamped updates of this device. */
async function writePlan(db: RepoOrganizerDb, plan: ImportPlan, meta: WriteMeta): Promise<void> {
  if (plan.clearFirst) {
    await clearUserData(db);
  }
  await writeRecords(db, plan.writes);
  await db.folders.bulkPut(
    plan.repaired.map((folder) =>
      folderRecordSchema.parse({ ...folder, ...liveMeta(meta, folder) }),
    ),
  );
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
    // Read before the transaction: the device id lives in `meta`, which it does not cover.
    const writeMeta = await (options.meta ?? createSyncMetaSource(db, { clock })).forWrite();
    return await db.transaction(
      'rw',
      tables,
      async (): Promise<Result<ImportOutcome, ImportError>> => {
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
        await writePlan(db, plan, writeMeta);
        return ok({ backupId: backup.id, preview: plan.preview });
      },
    );
  } catch {
    (options.logger ?? sharedLogger).warn('An import failed and was rolled back.', { mode });
    return err(IMPORT_STORAGE_ERROR);
  }
}

/** Restores the user data of a backup (undo of the import that took it). */
export async function undoImport(
  db: RepoOrganizerDb,
  backupId: string,
  options: Pick<ImportOptions, 'logger'> = {},
): Promise<Result<void, ImportError>> {
  try {
    return await db.transaction(
      'rw',
      [...userDataTables(db), db.backups],
      async (): Promise<Result<void, ImportError>> => {
        const backup = await db.backups.get(backupId);
        if (backup === undefined) {
          return err(BACKUP_NOT_FOUND);
        }
        const parsed = validateExportFile(backup.file);
        if (!parsed.success) {
          return parsed;
        }
        await clearUserData(db);
        await writeRecords(db, parsed.data.file);
        return ok(undefined);
      },
    );
  } catch {
    (options.logger ?? sharedLogger).warn('Undo of an import failed and was rolled back.');
    return err(IMPORT_STORAGE_ERROR);
  }
}
