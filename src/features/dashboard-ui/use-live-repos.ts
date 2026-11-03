// The stored repositories, kept live with Dexie's liveQuery: the background writes each synced
// page, and the dashboard sees it without a reload (A20). `refreshKey` reads the table again
// when it changes (the fallback of A20: the dashboard passes the end of each sync).
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { logger } from '@/shared/logger';

export interface LiveReposOptions {
  /** Reads the table again whenever it changes. */
  readonly refreshKey?: string;
  readonly db?: RepoOrganizerDb;
}

export interface LiveRepos {
  /** Every stored repository, or null until the first read finishes. */
  readonly repos: readonly Repo[] | null;
  /** Whether the last read failed. */
  readonly failed: boolean;
}

export function useLiveRepos(options: LiveReposOptions = {}): LiveRepos {
  const { refreshKey = '', db = getDb() } = options;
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

  return { repos, failed: false };
}
