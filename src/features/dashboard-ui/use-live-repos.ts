// The stored repositories, kept live with Dexie's liveQuery: the background writes each synced
// page, and the dashboard sees it without a reload (A20). `refreshKey` reads the table again
// when it changes (the fallback of A20: the dashboard passes the end of each sync).
// Review M2: while a sync writes page after page, a live count signals the writes and the whole
// table is read at most once per `throttleMs`, so the views are not rebuilt for every page.
// Review L11: a failed read is reported, so the library shows an error, not an empty list.
// Perf (2026-11-12): `enabled` false reads nothing (the popup on a repository page reads the whole
// library only once its link form unfolds).
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { createRepoStore, type RepoStore } from '@/features/corpus/repo-store';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { logger } from '@/shared/logger';

export interface LiveReposOptions {
  /** Reads the table again whenever it changes. */
  readonly refreshKey?: string;
  /** Above 0, writes are read at most once per this many milliseconds (during a sync). */
  readonly throttleMs?: number;
  readonly db?: RepoOrganizerDb;
  /** False reads nothing until it turns true (true by default). */
  readonly enabled?: boolean;
}

export interface LiveRepos {
  /** Every stored repository, or null until the first read finishes. */
  readonly repos: readonly Repo[] | null;
  /** Whether the last read failed. */
  readonly failed: boolean;
}

interface Sink {
  readonly read: (repos: readonly Repo[]) => void;
  readonly fail: () => void;
}

/** Reads the whole table after every write. Returns a function that stops. */
function followEachWrite(store: RepoStore, sink: Sink): () => void {
  const subscription = liveQuery(() => store.findAll()).subscribe({
    next: sink.read,
    error: sink.fail,
  });
  return () => {
    subscription.unsubscribe();
  };
}

/** Reads the whole table at most once per `intervalMs`, after writes signalled by a live count. */
function followThrottled(
  db: RepoOrganizerDb,
  store: RepoStore,
  intervalMs: number,
  sink: Sink,
): () => void {
  let live = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastRead = 0;
  const read = (): void => {
    timer = null;
    lastRead = Date.now();
    store.findAll().then(
      (repos) => {
        if (live) {
          sink.read(repos);
        }
      },
      () => {
        if (live) {
          sink.fail();
        }
      },
    );
  };
  const schedule = (): void => {
    timer ??= setTimeout(read, Math.max(0, lastRead + intervalMs - Date.now()));
  };
  const subscription = liveQuery(() => db.repos.count()).subscribe({
    next: schedule,
    error: sink.fail,
  });
  return () => {
    live = false;
    subscription.unsubscribe();
    if (timer !== null) {
      clearTimeout(timer);
    }
  };
}

export function useLiveRepos(options: LiveReposOptions = {}): LiveRepos {
  const { refreshKey = '', throttleMs = 0, db = getDb(), enabled = true } = options;
  const [state, setState] = useState<LiveRepos>({ repos: null, failed: false });

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const store = createRepoStore(db);
    const sink: Sink = {
      read: (repos) => {
        setState({ repos, failed: false });
      },
      fail: () => {
        logger.warn('The stored repositories could not be read.');
        setState((current) => ({ repos: current.repos, failed: true }));
      },
    };
    return throttleMs > 0
      ? followThrottled(db, store, throttleMs, sink)
      : followEachWrite(store, sink);
  }, [db, refreshKey, throttleMs, enabled]);

  return state;
}
