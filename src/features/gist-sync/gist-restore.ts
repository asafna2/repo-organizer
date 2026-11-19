// Restore of a sync backup (second fix round): the backups of gist-backups.ts, pinned (taken when
// the sync was turned on) and rolling (taken before a merge wrote), are listed without their files,
// and one can be put back into the local database through the import's restore code
// (export-import/import.ts: checked again, then a replace with the stamps it had). The sync is
// turned off first, so no run merges the restored data away under the user. Turning it on again
// against the same gist merges as always: a record edited in the gist after the backup wins again.
// To make the restored data the gist's, delete the sync gist first, then turn the sync on.
import { restoreStoredFile } from '@/features/export-import/import';
import { userDataTables } from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import { disableGistSync } from './gist-sync';
import { clearNoteBases } from './note-bases';

export interface SyncBackupSummary {
  readonly id: string;
  readonly createdAt: string;
  readonly pinned: boolean;
}

/** The sync backups, newest first, without their files. */
export async function listSyncBackups(db: RepoOrganizerDb): Promise<readonly SyncBackupSummary[]> {
  const rows = await db.gistBackups.orderBy('createdAt').reverse().toArray();
  return rows.map((row) => ({ id: row.id, createdAt: row.createdAt, pinned: row.pinned === true }));
}

export interface RestoreDeps {
  readonly db: RepoOrganizerDb;
  readonly clock: Clock;
  readonly logger?: Logger;
}

/** Turns the sync off, then replaces the user data with the backup's; nothing changes on failure. */
export async function restoreSyncBackup(
  deps: RestoreDeps,
  id: string,
): Promise<Result<void, MessageKey>> {
  const { db } = deps;
  const backup = await db.gistBackups.get(id);
  if (backup === undefined) {
    return err('errors.gist.backupNotFound');
  }
  const at = new Date(deps.clock.now()).toISOString();
  try {
    return await db.transaction(
      'rw',
      [...userDataTables(db), db.repos, db.gistState, db.gistNoteBases],
      async (): Promise<Result<void, MessageKey>> => {
        await disableGistSync(db);
        await clearNoteBases(db);
        const restored = await restoreStoredFile(db, backup.file, at);
        if (!restored.success) {
          throw new Error('The backup file failed its check.');
        }
        return ok(undefined);
      },
    );
  } catch {
    (deps.logger ?? sharedLogger).warn('A sync backup could not be restored; nothing changed.');
    return err('errors.gist.restoreFailed');
  }
}
