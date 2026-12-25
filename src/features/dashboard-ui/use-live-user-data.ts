// The user data (tags, taggings, notes, links, saved repositories; from Phase 4 the folders, their
// memberships and the read snapshot of the GitHub Lists; from Phase 5 the follow-ups), kept live
// with Dexie's
// liveQuery and indexed by repository for the views (search/repo-view.ts). The index is built
// once per change and kept in state, so its object changes only after a write: the dashboard
// rebuilds its 10,000 views only then. Like useLiveRepos (review M2), while a sync runs the
// changes are delivered at most once per `throttleMs`, and `refreshKey` reads the tables again.
// Code review L5 (round 3): the fork statuses (GitHub-derived) have a live query of their own,
// delivered at most once a second, so the writes of "Check now" (about one a second, outside a
// sync) read no other table and index no user data again. Perf (2026-11-12): `enabled` false reads
// nothing (the popup on a repository page reads every user table only on demand). Code review
// LOW-3 (D63): the statuses can come after the user data, so the data counts as read only once both
// are in (a fork that shows only its original's tags is never unsorted for one render, which the
// triage queue would record); a failed read of the statuses gives none instead of holding it back.
// Perf (E2E grid scroll, 2026-12-25): when a sync stops, both are read again (A20, `refreshKey`);
// a read that finds the same rows keeps the objects on screen, so the library does not build every
// view again for nothing (same-rows.ts). A read after a failed one always delivers. Only the first
// read of a subscription is compared: a later one follows a write, which always changes a row, and
// on a big library the comparison costs tens of milliseconds (code review, 2026-12-25).
import { liveQuery } from 'dexie';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EMPTY_USER_DATA,
  indexForks,
  indexUserData,
  type RepoUserData,
  type UserDataRecords,
} from '@/features/search/repo-view';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus, Tag } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { sameRows } from './same-rows';
import { throttleLatest } from './throttle-latest';

export interface LiveUserDataOptions {
  /** Reads the tables again whenever it changes (the end of a sync). */
  readonly refreshKey?: string;
  /** Above 0, changes are delivered at most once per this many milliseconds (during a sync). */
  readonly throttleMs?: number;
  readonly db?: RepoOrganizerDb;
  /** False reads nothing until it turns true (true by default). */
  readonly enabled?: boolean;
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
    | 'followUps'
  >
>;

const EMPTY: LiveUserData = { data: EMPTY_USER_DATA, tags: [], hasData: false, failed: false };

/** The fork statuses reach the dashboard at most this often (L5). */
export const FORK_STATUS_THROTTLE_MS = 1000;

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
      db.followUps,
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
      followUps: await db.followUps.toArray(),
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
  const folderLists = [records.folders, records.folderItems, records.followUps];
  return {
    data: indexUserData(records),
    tags: records.tags.filter(isLive).toSorted(byNormalized),
    hasData: [...lists, ...folderLists].some((list) => list.some(isLive)),
    failed: false,
  };
}

/** Whether two reads of the user tables found the same rows in every table. */
function sameRecords(a: Records, b: Records): boolean {
  return (Object.keys(a) as (keyof Records)[]).every((key) => sameRows(a[key], b[key]));
}

/** The fork statuses; a database that cannot give them fails the read, it never throws. */
function readForkStatus(db: RepoOrganizerDb): Promise<readonly ForkStatus[]> {
  try {
    return db.forkStatus.toArray();
  } catch {
    return Promise.reject(new Error('The fork statuses could not be read.'));
  }
}

/** L5: the fork statuses, live and throttled, apart from the user data; null until first read. */
function useLiveForkStatus(
  db: RepoOrganizerDb,
  refreshKey: string,
  enabled: boolean,
): readonly ForkStatus[] | null {
  const [forks, setForks] = useState<readonly ForkStatus[] | null>(null);
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const gate = throttleLatest<readonly ForkStatus[]>(FORK_STATUS_THROTTLE_MS, (rows) => {
      setForks((current) => (current !== null && sameRows(current, rows) ? current : rows));
    });
    const subscription = liveQuery(() => readForkStatus(db)).subscribe({
      next: (rows) => {
        gate.push(rows);
      },
      error: () => {
        logger.warn('The fork statuses could not be read.');
        setForks((current) => current ?? []);
      },
    });
    return () => {
      subscription.unsubscribe();
      gate.stop();
    };
  }, [db, refreshKey, enabled]);
  return forks;
}

export function useLiveUserData(options: LiveUserDataOptions = {}): LiveUserData {
  const { refreshKey = '', throttleMs = 0, db = getDb(), enabled = true } = options;
  const [state, setState] = useState<LiveUserData>(EMPTY);
  const shown = useRef<Records | null>(null);
  const forks = useLiveForkStatus(db, refreshKey, enabled);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const first = { current: true };
    const deliver = (records: Records): void => {
      const same = first.current && shown.current !== null && sameRecords(shown.current, records);
      first.current = false;
      // The rows kept on screen stay the baseline, so only one copy of them is held.
      shown.current = same ? shown.current : records;
      setState((current) =>
        same && current !== EMPTY && !current.failed ? current : toLiveUserData(records),
      );
    };
    const gate = throttleMs > 0 ? throttleLatest(throttleMs, deliver) : null;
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
  }, [db, refreshKey, throttleMs, enabled]);

  // Before the first read of both nothing is shown (LOW-3); a failed read of the user data shows.
  return useMemo(
    () =>
      state === EMPTY || (forks === null && !state.failed)
        ? EMPTY
        : { ...state, data: { ...state.data, ...indexForks(forks ?? []) } },
    [state, forks],
  );
}
