import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach } from 'vitest';
import type { CorpusSyncDeps } from '../../src/features/corpus/corpus-sync';
import { createSyncStateStore } from '../../src/features/corpus/sync-state-store';
import { STARRED_FIRST_PAGE } from '../../src/features/github-api/starred-api';
import { createDb, type RepoOrganizerDb } from '../../src/shared/db/db';
import type { Repo, SyncState } from '../../src/shared/db/types';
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
  // The client and the run share one clock, as in production (rate limit times are clamped).
  const clock = overrides.clock ?? manualClock(SYNC_NOW);
  return {
    db,
    client: testClient({ clock }),
    clock,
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

/** The bookkeeping of a repository that the sync run `runId` saw starred. */
export function starredBy(runId: string, overrides: Partial<Repo> = {}): Partial<Repo> {
  return {
    sources: { starred: true, owned: false },
    seen: { starredRunId: runId, ownedRunId: null },
    starredAt: '2026-10-01T00:00:00Z',
    ...overrides,
  };
}

/** Answers the per-repository star check: 204 for the names in `starred`, else 404. */
export function starCheck(starred: readonly string[] = []): () => readonly string[] {
  let checked: readonly string[] = [];
  server.use(
    http.get(`${TEST_API}/user/starred/:owner/:name`, ({ params }) => {
      const fullName = `${String(params.owner)}/${String(params.name)}`;
      checked = [...checked, fullName];
      return new HttpResponse(null, { status: starred.includes(fullName) ? 204 : 404 });
    }),
  );
  return () => checked;
}
