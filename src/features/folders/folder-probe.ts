// Which repositories are in a folder, for the corpus cleanup (PRD 3.5).
import type { RepoOrganizerDb } from '@/shared/db/db';

export const FOLDER_PROBE_TABLES = ['folderItems', 'folders'] as const;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const reposInLiveFolders: (
  db: RepoOrganizerDb,
  ids: readonly number[],
) => Promise<ReadonlySet<number>> = notImplemented;
