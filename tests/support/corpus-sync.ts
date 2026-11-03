import { http } from 'msw';
import { afterEach, beforeEach } from 'vitest';
import type { CorpusSyncDeps } from '../../src/features/corpus/corpus-sync';
import { createSyncStateStore } from '../../src/features/corpus/sync-state-store';
import { STARRED_FIRST_PAGE } from '../../src/features/github-api/starred-api';
import { createDb, type RepoOrganizerDb } from '../../src/shared/db/db';
import type { SyncState } from '../../src/shared/db/types';
import { createLogger } from '../../src/shared/logger';
import { manualClock } from '../../src/shared/time/clock';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { testClient } from './github-client';

// Shared helpers for the corpus sync, reconcile and scheduler tests.

export const SYNC_NOW = Date.parse('2026-11-03T10:00:00Z');
export const SYNC_NOW_ISO = new Date(SYNC_NOW).toISOString();

/** A fresh fake-indexeddb database per test, deleted afterwards. */
export function setupTestDb(): () => RepoOrganizerDb {
  let db: RepoOrganizerDb | null = null;
  beforeEach(() => {
    db = createDb(`test-${crypto.randomUUID()}`);
  });
  afterEach(async () => {
    await db?.delete();
    db = null;
  });
  return () => {
    if (db === null) {
      throw new Error('setupTestDb() gives a database only inside a test.');
    }
    return db;
  };
}

/** Sync dependencies on the test API host, with run ids run-1, run-2, ... and a manual clock. */
export function syncDeps(
  db: RepoOrganizerDb,
  overrides: Partial<CorpusSyncDeps> = {},
): CorpusSyncDeps {
  let runs = 0;
  return {
    db,
    client: testClient(),
    clock: manualClock(SYNC_NOW),
    newRunId: () => {
      runs += 1;
      return `run-${String(runs)}`;
    },
    logger: createLogger({ dev: false }),
    ...overrides,
  };
}

export function pageOf(request: Request): number {
  return Number(new URL(request.url).searchParams.get('page') ?? '1');
}

/** Remembers the page number of every request a handler saw. */
export function requestLog(): {
  readonly onRequest: (request: Request) => void;
  readonly pages: () => readonly number[];
} {
  let pages: readonly number[] = [];
  return {
    onRequest: (request) => {
      pages = [...pages, pageOf(request)];
    },
    pages: () => pages,
  };
}

/** Answers the first request for `page` of `path` with `response`; later handlers answer the rest. */
export function failOnce(path: string, page: number, response: () => Response): void {
  let failed = false;
  server.use(
    http.get(`${TEST_API}${path}`, ({ request }) => {
      if (failed || pageOf(request) !== page) {
        return undefined;
      }
      failed = true;
      return response();
    }),
  );
}

export function starredPageUrl(page: number): string {
  return `${TEST_API}${STARRED_FIRST_PAGE}&page=${String(page)}`;
}

export async function loadStates(
  db: RepoOrganizerDb,
): Promise<{ readonly starred: SyncState; readonly owned: SyncState }> {
  const store = createSyncStateStore(db);
  return { starred: await store.load('starred'), owned: await store.load('owned') };
}

export async function seedState(db: RepoOrganizerDb, state: SyncState): Promise<void> {
  await createSyncStateStore(db).save(state);
}
