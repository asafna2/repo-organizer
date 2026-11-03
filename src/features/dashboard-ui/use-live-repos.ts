// The stored repositories, kept live with Dexie's liveQuery: the background writes each synced
// page, and the dashboard sees it without a reload (A20). `refreshKey` reads the table again
// when it changes (the fallback of A20: the dashboard passes the end of each sync).
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { logger } from '@/shared/logger';

/** Every stored repository, or null until the first read finishes. */
export function useLiveRepos(
  refreshKey = '',
  db: RepoOrganizerDb = getDb(),
): readonly Repo[] | null {
  const [repos, setRepos] = useState<readonly Repo[] | null>(null);

  useEffect(() => {
    const store = createRepoStore(db);
    const subscription = liveQuery(() => store.findAll()).subscribe({
      next: (next) => {
        setRepos(next);
      },
      error: () => {
        logger.warn('The stored repositories could not be read.');
        setRepos([]);
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db, refreshKey]);

  return repos;
}
