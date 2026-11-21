// Backups of Gist sync (PRD 3.7, R7, T8.06; fix round decision 4, code review M6): the user data
// as it was, a whole export file, in `gistBackups` (version 8). Three kinds, each with its own
// retention, so no kind ever pushes out another:
// - rolling: taken before a merge writes, at most once a run; the newest three stay;
// - pinned: taken when the user turns the sync on, before the first sync; the oldest stays for
//   ever and the newest two with it (re-review N13), so the data from before the first sync is
//   always there;
// - before restore (third fix round, re-review 2 M-3): the data as it was when the user restored
//   a backup; the newest two stay.
// Listed and restored by gist-restore.ts. They live apart from the import's backups
// (export-import/backup-store.ts), so syncs never push out the backup an import's undo needs. Run
// inside the transaction of the write a backup protects, so both commit or roll back together.
// `createdAt` is a stamp after the newest backup, so the order holds when the clock steps back.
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
/** The before-restore backups kept. */
export const MAX_RESTORE_BACKUPS = 2;

export type BackupKind = 'rolling' | 'pinned' | 'restore';

const kindOf = (backup: GistBackup): BackupKind =>
  backup.reason === 'restore' ? 'restore' : backup.pinned === true ? 'pinned' : 'rolling';

/** The backups of a kind past its retention, oldest first. */
function overRetention(kind: BackupKind, all: readonly GistBackup[]): readonly GistBackup[] {
  const same = all.filter((each) => kindOf(each) === kind);
  if (kind === 'pinned') {
    // Re-review N13: the oldest pinned backup (the data from before the first sync) stays.
    const later = same.slice(1);
    return later.slice(0, Math.max(0, later.length - (MAX_PINNED_BACKUPS - 1)));
  }
  const keep = kind === 'restore' ? MAX_RESTORE_BACKUPS : MAX_GIST_BACKUPS;
  return same.slice(0, Math.max(0, same.length - keep));
}

export async function putGistBackup(
  db: RepoOrganizerDb,
  id: string,
  file: ExportFile,
  clock: Clock,
  kind: BackupKind = 'rolling',
): Promise<GistBackup> {
  const newest = await db.gistBackups.orderBy('createdAt').lastKey();
  const createdAt = nextStamp(clock.now(), [typeof newest === 'string' ? newest : null]);
  const backup: GistBackup = {
    id,
    createdAt,
    file,
    ...(kind === 'pinned' ? { pinned: true } : {}),
    ...(kind === 'restore' ? { reason: 'restore' as const } : {}),
  };
  await db.gistBackups.put(backup);
  const all = await db.gistBackups.orderBy('createdAt').toArray();
  await db.gistBackups.bulkDelete(overRetention(kind, all).map((each) => each.id));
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
  options: { readonly at: string; readonly pinned: boolean; readonly reason?: 'restore' },
): Promise<GistBackup> {
  const file = buildExportFile(current, await readRepoRefs(deps.db, current), {
    exportedAt: options.at,
    appVersion: deps.appVersion,
  });
  if (!file.success) {
    throw new Error('The user data failed its schema; the sync writes nothing.');
  }
  const kind: BackupKind =
    options.reason === 'restore' ? 'restore' : options.pinned ? 'pinned' : 'rolling';
  return putGistBackup(deps.db, deps.newId(), file.data, deps.clock, kind);
}
