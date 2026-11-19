// Restore of a sync backup (second and third fix rounds; re-review 2 M-3, R3-11 to R3-13). The
// backups of gist-backups.ts, pinned (taken when the sync was turned on), rolling (taken before a
// merge wrote) and before-restore ones, are listed without their files, and one can be put back
// into the local database. In one stamped transaction: the sync is turned off (so no run merges
// the restored data away under the user), the data as it is now is kept in a before-restore
// backup, then the backup's records come back as this device's edits, only where they differ
// from the current ones (restore-plan.ts). When the sync is on again, the restored data reaches
// the other devices by last write wins and the note vectors, and their edits made since, on other
// records, stay; an item another device added is never ended, nor is this device's folder or tag
// that holds one (M3-2, F-1), while an item in the backup goes back to its backup version. A device
// whose clock is behind may undo part of the restore with edits it never saw. The note rows are
// kept (R3-6) and the conflict copies too (R3-11). An unknown id, a file that fails its check, or
// a failed write changes nothing.
import { validateExportFile } from '@/features/export-import/export-file-schema';
import { importedFollowUps } from '@/features/export-import/import-follow-ups';
import { readUserData, userDataTables } from '@/features/export-import/user-data-snapshot';
import { retireUnsourcedRepos } from '@/features/corpus/unsourced-repos';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FollowUp } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { stampedTransaction, type SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { backUpUserData } from './gist-backups';
import { disableGistSync } from './gist-sync';
import { RESTORED_COLLECTIONS, planRestore } from './restore-plan';

export interface SyncBackupSummary {
  readonly id: string;
  readonly createdAt: string;
  /** Taken when the sync was turned on. */
  readonly pinned: boolean;
  /** The data as it was before a restore. */
  readonly beforeRestore: boolean;
}

/** The sync backups, newest first, without their files. */
export async function listSyncBackups(db: RepoOrganizerDb): Promise<readonly SyncBackupSummary[]> {
  const rows = await db.gistBackups.orderBy('createdAt').reverse().toArray();
  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    pinned: row.pinned === true,
    beforeRestore: row.reason === 'restore',
  }));
}

export interface RestoreDeps {
  readonly db: RepoOrganizerDb;
  readonly clock: Clock;
  readonly meta: SyncMetaSource;
  readonly appVersion: string;
  readonly newId?: () => string;
  readonly logger?: Logger;
}

/** Turns the sync off, keeps the data as it is, then restores the backup; see the file comment. */
export async function restoreSyncBackup(
  deps: RestoreDeps,
  id: string,
): Promise<Result<void, MessageKey>> {
  const { db } = deps;
  const backup = await db.gistBackups.get(id);
  if (backup === undefined) {
    return err('errors.gist.backupNotFound');
  }
  const parsed = validateExportFile(backup.file);
  if (!parsed.success) {
    return err('errors.gist.restoreFailed');
  }
  const now = deps.clock.now();
  const at = new Date(now).toISOString();
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const tables = [...userDataTables(db), db.repos, db.gistState, db.gistBackups];
  try {
    await stampedTransaction(db, deps.meta, tables, async (meta) => {
      await disableGistSync(db);
      const current = await readUserData(db);
      await backUpUserData({ ...deps, newId }, current, { at, pinned: false, reason: 'restore' });
      const plan = planRestore(current, parsed.data.file, meta);
      for (const collection of RESTORED_COLLECTIONS) {
        const records = plan[collection] ?? [];
        const puts =
          collection === 'followUps'
            ? importedFollowUps(records as unknown as readonly FollowUp[], now)
            : records;
        await db.table(collection).clear();
        await db.table(collection).bulkPut([...puts]);
      }
      await retireUnsourcedRepos(db, at);
    });
    return ok(undefined);
  } catch {
    (deps.logger ?? sharedLogger).warn('A sync backup could not be restored; nothing changed.');
    return err('errors.gist.restoreFailed');
  }
}
