// Perf (2026-11-12): the popup's view of the page's repository and the folder tree, live from
// IndexedDB (page-entry.ts, through Dexie's liveQuery), so a save or an edit in the dashboard
// shows at once. Null until the first read; a failed read is reported, never an empty answer.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { logger } from '@/shared/logger';
import { loadPageEntry, type PageEntry } from './page-entry';

export interface LivePageEntry {
  readonly page: PageEntry | null;
  readonly failed: boolean;
}

/** D63: `forkTags` gives an own fork's view its original's tags (settings.v1). */
export function usePageEntry(
  db: RepoOrganizerDb,
  fullName: string,
  forkTags = false,
): LivePageEntry {
  const [state, setState] = useState<LivePageEntry>({ page: null, failed: false });
  useEffect(() => {
    const subscription = liveQuery(() => loadPageEntry(db, fullName, { forkTags })).subscribe({
      next: (page) => {
        setState({ page, failed: false });
      },
      error: () => {
        logger.warn('The repository of the page could not be read.');
        setState((current) => ({ ...current, failed: true }));
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db, fullName, forkTags]);
  return state;
}
