// Backups of Gist sync (PRD 3.7, R7, T8.06; fix round decision 4, code review M6): the user data
// as it was, a whole export file, in `gistBackups` (version 8). Two kinds:
// - rolling: taken before a merge writes, at most once a run; the newest three stay;
// - pinned: taken when the user turns the sync on, before the first sync; the oldest stays for
//   ever and the newest two with it (re-review N13), and rolling backups never push one out, so
//   the data from before the first sync is always there. Listed and restored by gist-restore.ts.
// They live apart from the import's backups (export-import/backup-store.ts), so syncs never push
// out the backup an import's undo needs. Run inside the transaction of the write a backup
// protects, so both commit or roll back together. `createdAt` is a stamp after the newest backup,
// so the order holds when the clock steps back.
import { buildExportFile, readRepoRefs } from '@/features/export-import/export';
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistBackup } from '@/shared/db/gist-types';
import type { ExportFile } from '@/shared/db/types';
import { nextStamp } from '@/shared/sync-meta/stamp';
import type { Clock } from '@/shared/time/clock';

export const MAX_GIST_BACKUPS = 3;
/** The pinned backups kept: the oldest for ever, and the newest two (re-review N13). */
export const MAX_PINNED_BACKUPS = 3;

export async function putGistBackup(
  db: RepoOrganizerDb,
  id: string,
  file: ExportFile,
  clock: Clock,
  pinned = false,
): Promise<GistBackup> {
  const newest = await db.gistBackups.orderBy('createdAt').lastKey();
  const createdAt = nextStamp(clock.now(), [typeof newest === 'string' ? newest : null]);
  const backup: GistBackup = { id, createdAt, file, ...(pinned ? { pinned: true } : {}) };
  await db.gistBackups.put(backup);
  const kind = (await db.gistBackups.orderBy('createdAt').toArray()).filter(
    (each) => (each.pinned === true) === pinned,
  );
  // Re-review N13: the oldest pinned backup (the data from before the first sync) stays for ever.
  const later = kind.slice(1);
  const candidates = pinned ? later : kind;
  const keep = pinned ? MAX_PINNED_BACKUPS - 1 : MAX_GIST_BACKUPS;
  const dropped = candidates.slice(0, Math.max(0, candidates.length - keep));
  await db.gistBackups.bulkDelete(dropped.map((b) => b.id));
  return backup;
}

export interface BackupDeps {
  readonly db: RepoOrganizerDb;
  readonly clock: Clock;
  readonly appVersion: string;
  readonly newId: () => string;
}

/** Backs up `current` (the user data as it is now); throws when a record fails its schema. */
export async function backUpUserData(
  deps: BackupDeps,
  current: UserDataSnapshot,
  options: { readonly at: string; readonly pinned: boolean },
): Promise<GistBackup> {
  const file = buildExportFile(current, await readRepoRefs(deps.db, current), {
    exportedAt: options.at,
    appVersion: deps.appVersion,
  });
  if (!file.success) {
    throw new Error('The user data failed its schema; the sync writes nothing.');
  }
  return putGistBackup(deps.db, deps.newId(), file.data, deps.clock, options.pinned);
}
