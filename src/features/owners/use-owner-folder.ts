// Whether the folder an owner import would make is there already (D47, T7.23): a live top-level
// folder of the owner's name (existingOwnerFolder, the rule the plan follows), which the import
// fills instead of making a second one. The picker's folder choice says so (the user's question,
// 2026-11-12: "will I get a warning if the folder exists?"). Read live from IndexedDB like the
// dashboard does (same origin), so a folder made or deleted in another tab shows at once. Null
// until the first read, so the choice can say it is busy. Code review L5: a read that fails keeps
// the last answer (false when there is none yet: the choice offers a new folder, as before, and
// the preview still says what the import does), and the warning names the error. Dexie reads
// again only after a write to the folders, so a first read that failed stays false until then.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { logger } from '@/shared/logger';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { existingOwnerFolder } from './import-plan';

async function hasOwnerFolder(db: RepoOrganizerDb, login: string): Promise<boolean> {
  const folders = (await db.folders.toArray()).filter(isLive);
  return existingOwnerFolder(folders, login) !== null;
}

/** The error's name only: logs never carry folder names (user-store.ts). */
function reasonOf(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown';
}

/** True or false once the folders were read; null before the first read. */
export function useOwnerFolderExists(login: string, db: RepoOrganizerDb = getDb()): boolean | null {
  const [exists, setExists] = useState<boolean | null>(null);
  useEffect(() => {
    const subscription = liveQuery(() => hasOwnerFolder(db, login)).subscribe({
      next: setExists,
      error: (error: unknown) => {
        logger.warn('The folders could not be read for the owner import.', {
          reason: reasonOf(error),
        });
        setExists((last) => last ?? false);
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db, login]);
  return exists;
}
