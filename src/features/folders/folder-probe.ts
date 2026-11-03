// Which repositories are in a folder, for the corpus cleanup of PRD 3.5: a gone repository with
// a live folder membership has user data, so the 30-day cleanup keeps it (FR-02, FR-06). Only a
// live membership of a live folder counts, as in the views. Dexie only: it reads the tables
// named in FOLDER_PROBE_TABLES and works alone or inside a transaction that covers them, such as
// the cleanup's own. It is wired into the user data probe of corpus/ when the branches merge.
import type { RepoOrganizerDb } from '@/shared/db/db';
import { isLive } from '@/shared/sync-meta/sync-meta';

/** The tables `reposInLiveFolders` reads; a transaction around it must cover them. */
export const FOLDER_PROBE_TABLES = ['folderItems', 'folders'] as const;

/** The ids among `ids` with a live membership in a live folder. */
export async function reposInLiveFolders(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlySet<number>> {
  if (ids.length === 0) {
    return new Set<number>();
  }
  const items = (
    await db.folderItems
      .where('repoId')
      .anyOf([...ids])
      .toArray()
  ).filter(isLive);
  const folderIds = [...new Set(items.map((item) => item.folderId))];
  const folders = await db.folders.bulkGet(folderIds);
  const liveFolders: ReadonlySet<string> = new Set(
    folders.flatMap((folder) => (folder !== undefined && isLive(folder) ? [folder.id] : [])),
  );
  return new Set(items.filter((item) => liveFolders.has(item.folderId)).map((item) => item.repoId));
}
