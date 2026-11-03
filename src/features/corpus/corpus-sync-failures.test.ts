import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { starredAtOf, starredItemsJson, storedRepo } from '../../../tests/fixtures/corpus';
import {
  TEST_API,
  starredHandler,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  loadStates,
  requestLog,
  seedState,
  setupTestDb,
  starredPageUrl,
  syncDeps,
} from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { initialSyncState } from '@/shared/db/schema';
import { CHECKPOINT_MAX_AGE_MS, resumeSync, runFullSync, runIncrementalSync } from './corpus-sync';
import { createRepoStore } from './repo-store';

const testDb = setupTestDb();

describe('cancel during a request', () => {
  it('treats an aborted request as a cancel, not as a network failure', async () => {
    const controller = new AbortController();
    server.use(
      http.get(`${TEST_API}/user/starred`, () => {
        controller.abort();
        return new Promise<Response>(() => undefined);
      }),
    );

    const result = await runFullSync(syncDeps(testDb(), { signal: controller.signal }));

    expect(result.status).toBe('cancelled');
    expect((await loadStates(testDb())).starred).toMatchObject({ phase: 'idle', runId: null });
  });

  it('cancels an incremental sync before its first page', async () => {
    const log = requestLog();
    server.use(starredHandler(starredItemsJson(10), { onRequest: log.onRequest }));
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      lastFullAt: '2026-11-02T10:00:00Z',
    });
    const controller = new AbortController();
    controller.abort();

    const result = await runIncrementalSync(syncDeps(testDb(), { signal: controller.signal }));

    expect(result.outcomes).toEqual([
      { status: 'cancelled', source: 'starred', mode: 'incremental' },
    ]);
    expect(log.pages()).toEqual([]);
  });
});

describe('local database failures', () => {
  it('stops a full run when a page cannot be written and keeps the last checkpoint', async () => {
    server.use(starredHandler(starredItemsJson(10)), userReposHandler([]));
    vi.spyOn(testDb().repos, 'bulkPut').mockRejectedValue(new Error('QuotaExceededError'));

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('failed');
    expect(result.error).toMatchObject({ code: 'storage', messageKey: 'errors.sync.storage' });
    expect(result.retryAt).toBeNull();
    const { starred } = await loadStates(testDb());
    expect(starred).toMatchObject({ phase: 'error', runId: 'run-1' });
    expect(starred.nextUrl).toContain('/user/starred');
    expect(await testDb().repos.count()).toBe(0);
  });

  it('stops an incremental run when its new stars cannot be written', async () => {
    server.use(starredHandler(starredItemsJson(10)));
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      highWaterMark: starredAtOf(5),
      lastFullAt: '2026-11-02T10:00:00Z',
    });
    vi.spyOn(testDb().repos, 'bulkPut').mockRejectedValue(new Error('QuotaExceededError'));

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(result.error?.code).toBe('storage');
    expect((await loadStates(testDb())).starred.highWaterMark).toBe(starredAtOf(5));
  });

  it('answers a failed result instead of throwing when the database is closed', async () => {
    testDb().close({ disableAutoOpen: true });

    const result = await runFullSync(syncDeps(testDb()));

    expect(result).toMatchObject({ status: 'failed', outcomes: [], retryAt: null });
    expect(result.error?.code).toBe('storage');
  });
});

describe('resume and defaults', () => {
  it('starts again from page 1 when the resume alarm finds a stale checkpoint', async () => {
    const log = requestLog();
    server.use(starredHandler(starredItemsJson(150), { onRequest: log.onRequest }));
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      mode: 'full',
      runId: 'run-stale',
      nextUrl: starredPageUrl(2),
      checkpointAt: new Date(SYNC_NOW - CHECKPOINT_MAX_AGE_MS - 1).toISOString(),
    });

    const result = await resumeSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(log.pages()).toEqual([1, 2]);
  });

  it('resumes a fresh checkpoint when a full sync is asked for again', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(300), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      phase: 'error',
      mode: 'full',
      runId: 'run-open',
      nextUrl: starredPageUrl(3),
      checkpointAt: new Date(SYNC_NOW - 60_000).toISOString(),
    });

    await runFullSync(syncDeps(testDb()));

    expect(log.pages()).toEqual([3]);
  });

  it('works with only a database and a client: system clock, random run ids, shared log', async () => {
    server.use(starredHandler(starredItemsJson(2)), userReposHandler([]));
    await createRepoStore(testDb()).putMany([storedRepo(9000)]);

    const result = await runFullSync({ db: testDb(), client: testClient() });

    expect(result.status).toBe('completed');
    const repo = await createRepoStore(testDb()).findById(1);
    expect(repo?.seen.starredRunId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
