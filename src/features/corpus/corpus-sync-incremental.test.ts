import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  restRepoJson,
  starredAtOf,
  starredItemsJson,
  storedRepo,
} from '../../../tests/fixtures/corpus';
import {
  rateLimitHeaders,
  starredHandler,
  TEST_API,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { answer } from '../../../tests/support/github-client';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  failOnce,
  loadStates,
  requestLog,
  seedState,
  starredPageUrl,
  syncDeps,
  setupTestDb,
} from '../../../tests/support/corpus-sync';
import { initialSyncState } from '@/shared/db/schema';
import { createLogger } from '@/shared/logger';
import { runFullSync, runIncrementalSync, type PageProgress } from './corpus-sync';
import { createRepoStore } from './repo-store';

const testDb = setupTestDb();

async function seedFullRunDone(highWaterMark: string | null): Promise<void> {
  await seedState(testDb(), {
    ...initialSyncState('starred'),
    highWaterMark,
    lastFullAt: '2026-11-02T10:00:00Z',
    lastSuccessAt: '2026-11-02T10:00:00Z',
  });
}

describe('runIncrementalSync', () => {
  it('stops at the high-water mark and moves the mark to the newest star', async () => {
    const log = requestLog();
    server.use(starredHandler(starredItemsJson(300), { onRequest: log.onRequest }));
    await seedFullRunDone(starredAtOf(150));

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(result.outcomes).toEqual([
      { status: 'completed', source: 'starred', mode: 'incremental', pages: 2, items: 150 },
    ]);
    expect(log.pages()).toEqual([1, 2]);
    expect(await testDb().repos.count()).toBe(150);
    expect((await loadStates(testDb())).starred).toMatchObject({
      phase: 'idle',
      runId: null,
      highWaterMark: starredAtOf(0),
      lastFullAt: '2026-11-02T10:00:00Z',
      lastSuccessAt: SYNC_NOW_ISO,
    });
  });

  it('reads one page when nothing is newer than the mark', async () => {
    const log = requestLog();
    server.use(starredHandler(starredItemsJson(300), { onRequest: log.onRequest }));
    await seedFullRunDone(starredAtOf(0));

    await runIncrementalSync(syncDeps(testDb()));

    expect(log.pages()).toEqual([1]);
    expect(await testDb().repos.count()).toBe(0);
    expect((await loadStates(testDb())).starred.highWaterMark).toBe(starredAtOf(0));
  });

  it('walks every page when a completed full sync found no stars', async () => {
    const log = requestLog();
    server.use(starredHandler(starredItemsJson(120), { onRequest: log.onRequest }));
    await seedFullRunDone(null);

    await runIncrementalSync(syncDeps(testDb()));

    expect(log.pages()).toEqual([1, 2]);
    expect((await loadStates(testDb())).starred.highWaterMark).toBe(starredAtOf(0));
  });

  it('keeps the old mark when the run fails half way', async () => {
    server.use(starredHandler(starredItemsJson(300)));
    failOnce('/user/starred', 2, () => answer(502));
    await seedFullRunDone(starredAtOf(250));

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('http');
    expect((await loadStates(testDb())).starred).toMatchObject({
      phase: 'error',
      highWaterMark: starredAtOf(250),
    });
  });

  it('runs a full sync instead when no full sync has completed yet', async () => {
    const owned = requestLog();
    server.use(
      starredHandler(starredItemsJson(10)),
      userReposHandler([restRepoJson(900)], { onRequest: owned.onRequest }),
    );

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(result.outcomes.map((outcome) => [outcome.source, outcome.mode])).toEqual([
      ['starred', 'full'],
      ['owned', 'full'],
    ]);
    expect(owned.pages()).toEqual([1]);
    expect((await loadStates(testDb())).starred.lastFullAt).toBe(SYNC_NOW_ISO);
  });

  it('runs a full sync instead when the last one is more than a day old (review M3)', async () => {
    const owned = requestLog();
    server.use(
      starredHandler(starredItemsJson(10)),
      userReposHandler([restRepoJson(900)], { onRequest: owned.onRequest }),
    );
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      highWaterMark: starredAtOf(0),
      lastFullAt: new Date(SYNC_NOW - 24 * 60 * 60_000 - 1).toISOString(),
    });

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(result.outcomes.map((outcome) => outcome.mode)).toEqual(['full', 'full']);
    expect(owned.pages()).toEqual([1]);
  });

  it('resumes an unfinished full run instead of starting an incremental one', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(300), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      mode: 'full',
      runId: 'run-open',
      nextUrl: starredPageUrl(3),
      checkpointAt: SYNC_NOW_ISO,
      highWaterMark: starredAtOf(0),
      lastFullAt: '2026-11-02T10:00:00Z',
    });

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(log.pages()).toEqual([3]);
    expect(result.outcomes[0]).toMatchObject({ source: 'starred', mode: 'full' });
  });
});

describe('errors and cancel', () => {
  it('stops on 401 without touching stored repositories (PRD 3.5)', async () => {
    const owned = requestLog();
    const before = [storedRepo(1), storedRepo(2, { sources: { starred: true, owned: true } })];
    await createRepoStore(testDb()).putMany(before);
    server.use(
      http.get(`${TEST_API}/user/starred`, () => answer(401, { message: 'Bad credentials' })),
      userReposHandler([], { onRequest: owned.onRequest }),
    );

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('auth');
    expect(result.retryAt).toBeNull();
    expect(await createRepoStore(testDb()).findAll()).toEqual(before);
    expect(owned.pages()).toEqual([]);
    expect((await loadStates(testDb())).starred.lastError).toEqual({
      code: 'auth',
      message: 'errors.github.auth',
      at: SYNC_NOW_ISO,
    });
  });

  it('waits for the rate limit reset and keeps the checkpoint', async () => {
    const resetSeconds = Math.floor(SYNC_NOW / 1000) + 1800;
    server.use(
      http.get(`${TEST_API}/user/starred`, () =>
        answer(403, { message: 'API rate limit exceeded' }, rateLimitHeaders(0, resetSeconds)),
      ),
    );

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('rate-limit');
    expect(result.retryAt).toBe(resetSeconds * 1000);
    expect((await loadStates(testDb())).starred).toMatchObject({ phase: 'error', runId: 'run-1' });
  });

  it('cancels at the next page and abandons the run without marking anything', async () => {
    const controller = new AbortController();
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(300), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    const onPage = (progress: PageProgress): Promise<void> => {
      if (progress.pages === 1) {
        controller.abort();
      }
      return Promise.resolve();
    };

    const result = await runFullSync(syncDeps(testDb(), { signal: controller.signal, onPage }));

    expect(result.status).toBe('cancelled');
    expect(log.pages()).toEqual([1]);
    expect(await testDb().repos.count()).toBe(100);
    const { starred, owned } = await loadStates(testDb());
    expect(starred).toMatchObject({ phase: 'idle', runId: null, nextUrl: null, lastFullAt: null });
    expect(owned).toMatchObject({ phase: 'idle', runId: null, nextUrl: null });
  });

  it('logs codes and counts, never names or URLs', async () => {
    const logger = createLogger({ dev: false });
    server.use(starredHandler(starredItemsJson(150)), userReposHandler([]));
    failOnce('/user/starred', 2, () => answer(500));

    await runFullSync(syncDeps(testDb(), { logger }));

    const logged = JSON.stringify(logger.entries());
    expect(logger.entries().length).toBeGreaterThan(0);
    expect(logged).not.toContain('example-user');
    expect(logged).not.toContain(TEST_API);
  });
});
