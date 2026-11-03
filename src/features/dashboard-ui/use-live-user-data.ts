// The user data (tags, taggings, notes, links, saved repositories; from Phase 4 the folders, their
// memberships and the read snapshot of the GitHub Lists), kept live with Dexie's
// liveQuery and indexed by repository for the views (search/repo-view.ts). The index is built
// once per change and kept in state, so its object changes only after a write: the dashboard
// rebuilds its 10,000 views only then. Like useLiveRepos (review M2), while a sync runs the
// changes are delivered at most once per `throttleMs`, and `refreshKey` reads the tables again.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import {
  EMPTY_USER_DATA,
  indexUserData,
  type RepoUserData,
  type UserDataRecords,
} from '@/features/search/repo-view';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import { isLive } from '@/shared/sync-meta/sync-meta';

export interface LiveUserDataOptions {
  /** Reads the tables again whenever it changes (the end of a sync). */
  readonly refreshKey?: string;
  /** Above 0, changes are delivered at most once per this many milliseconds (during a sync). */
  readonly throttleMs?: number;
  readonly db?: RepoOrganizerDb;
}

export interface LiveUserData {
  /** The live records indexed by repository; a new object only after a write. */
  readonly data: RepoUserData;
  /** Every live tag, by normalized name: the tag picker's vocabulary. */
  readonly tags: readonly Tag[];
  /** Whether any live tag, tagging, note, link or saved repository exists. */
  readonly hasData: boolean;
  /** Whether the last read failed. */
  readonly failed: boolean;
}

type Records = Required<
  Pick<
    UserDataRecords,
    | 'tags'
    | 'repoTags'
    | 'notes'
    | 'links'
    | 'savedRepos'
    | 'folders'
    | 'folderItems'
    | 'listsSnapshot'
  >
>;

const EMPTY: LiveUserData = { data: EMPTY_USER_DATA, tags: [], hasData: false, failed: false };

function readRecords(db: RepoOrganizerDb): Promise<Records> {
  return db.transaction(
    'r',
    [
      db.tags,
      db.repoTags,
      db.notes,
      db.links,
      db.savedRepos,
      db.folders,
      db.folderItems,
      db.listsSnapshot,
    ],
    async () => ({
      tags: await db.tags.toArray(),
      repoTags: await db.repoTags.toArray(),
      notes: await db.notes.toArray(),
      links: await db.links.toArray(),
      savedRepos: await db.savedRepos.toArray(),
      folders: await db.folders.toArray(),
      folderItems: await db.folderItems.toArray(),
      listsSnapshot: await db.listsSnapshot.toArray(),
    }),
  );
}

function byNormalized(a: Tag, b: Tag): number {
  return a.normalized < b.normalized ? -1 : a.normalized > b.normalized ? 1 : 0;
}

/** The state for a set of records: the index, the vocabulary and whether anything is live. */
export function toLiveUserData(records: Records): LiveUserData {
  // The Lists snapshot comes from GitHub: it is not user data.
  const lists = [records.tags, records.repoTags, records.notes, records.links, records.savedRepos];
  const folderLists = [records.folders, records.folderItems];
  return {
    data: indexUserData(records),
    tags: records.tags.filter(isLive).toSorted(byNormalized),
    hasData: [...lists, ...folderLists].some((list) => list.some(isLive)),
    failed: false,
  };
}

/** Delivers the newest value at most once per `intervalMs`; the first one at once. */
function throttle<T>(intervalMs: number, deliver: (value: T) => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  let pending: { readonly value: T } | null = null;
  const flush = (): void => {
    timer = null;
    last = Date.now();
    if (pending !== null) {
      const { value } = pending;
      pending = null;
      deliver(value);
    }
  };
  return {
    push: (value: T): void => {
      pending = { value };
      timer ??= setTimeout(flush, Math.max(0, last + intervalMs - Date.now()));
    },
    stop: (): void => {
      if (timer !== null) {
        clearTimeout(timer);
      }
    },
  };
}

export function useLiveUserData(options: LiveUserDataOptions = {}): LiveUserData {
  const { refreshKey = '', throttleMs = 0, db = getDb() } = options;
  const [state, setState] = useState<LiveUserData>(EMPTY);

  useEffect(() => {
    const deliver = (records: Records): void => {
      setState(toLiveUserData(records));
    };
    const gate = throttleMs > 0 ? throttle(throttleMs, deliver) : null;
    const subscription = liveQuery(() => readRecords(db)).subscribe({
      next: (records) => {
        if (gate === null) {
          deliver(records);
        } else {
          gate.push(records);
        }
      },
      error: () => {
        logger.warn('The user data could not be read.');
        setState((current) => ({ ...current, failed: true }));
      },
    });
    return () => {
      subscription.unsubscribe();
      gate?.stop();
    };
  }, [db, refreshKey, throttleMs]);

  return state;
}
