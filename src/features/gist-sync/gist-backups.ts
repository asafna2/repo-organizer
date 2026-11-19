// Backups before a Gist merge writes (PRD 3.7, R7, T8.06): the user data as it was, a whole export
// file, in `gistBackups` (version 8). Only the newest three stay. They live apart from the import's
// backups (export-import/backup-store.ts), so hourly syncs never push out the backup an import's
// undo needs. Run inside the transaction of the write it protects, so both commit or roll back
// together. `createdAt` is a stamp after the newest backup, so the order holds when the clock
// steps back.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistBackup } from '@/shared/db/gist-types';
import type { ExportFile } from '@/shared/db/types';
import { nextStamp } from '@/shared/sync-meta/stamp';
import type { Clock } from '@/shared/time/clock';

export const MAX_GIST_BACKUPS = 3;

export async function putGistBackup(
  db: RepoOrganizerDb,
  id: string,
  file: ExportFile,
  clock: Clock,
): Promise<GistBackup> {
  const newest = await db.gistBackups.orderBy('createdAt').lastKey();
  const createdAt = nextStamp(clock.now(), [typeof newest === 'string' ? newest : null]);
  const backup: GistBackup = { id, createdAt, file };
  await db.gistBackups.put(backup);
  const ids = await db.gistBackups.orderBy('createdAt').primaryKeys();
  await db.gistBackups.bulkDelete(ids.slice(0, Math.max(0, ids.length - MAX_GIST_BACKUPS)));
  return backup;
}
