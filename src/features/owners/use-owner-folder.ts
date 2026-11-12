// Whether the folder an owner import would make is there already (D47, T7.23): a live top-level
// folder of the owner's name (existingOwnerFolder, the rule the plan follows), which the import
// fills instead of making a second one. The picker's folder choice says so (the user's question,
// 2026-11-12: "will I get a warning if the folder exists?"). Read live from IndexedDB like the
// dashboard does (same origin), so a folder made or deleted in another tab shows at once. False
// until the first read and after a failed one: the choice then offers a new folder, as before,
// and the preview still says what the import does.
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

export function useOwnerFolderExists(login: string, db: RepoOrganizerDb = getDb()): boolean {
  const [exists, setExists] = useState(false);
  useEffect(() => {
    const subscription = liveQuery(() => hasOwnerFolder(db, login)).subscribe({
      next: setExists,
      error: () => {
        logger.warn('The folders could not be read for the owner import.');
        setExists(false);
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db, login]);
  return exists;
}
