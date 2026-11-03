import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { starredItemsJson, storedRepo } from '../../../tests/fixtures/corpus';
import { TEST_API, userReposHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  loadStates,
  pageOf,
  seedState,
  setupTestDb,
  starCheck,
  starredBy,
  syncDeps,
} from '../../../tests/support/corpus-sync';
import { initialSyncState } from '@/shared/db/schema';
import { resumeSync, runFullSync, runIncrementalSync } from './corpus-sync';
import { createRepoStore } from './repo-store';

// A walk always ends (review L4), and a run that wrote its last page finishes (review L1).
const testDb = setupTestDb();

/** Serves stars whose Link `next` is `nextOf(url, page)`; counts the requests. */
function serveStarsWithNext(nextOf: (url: URL, page: number) => string): () => number {
  let requests = 0;
  server.use(
    http.get(`${TEST_API}/user/starred`, ({ request }) => {
      requests += 1;
      const url = new URL(request.url);
      const page = pageOf(request);
      return HttpResponse.json(starredItemsJson(2, { firstId: page * 10 }), {
        headers: { link: `<${nextOf(url, page)}>; rel="next"` },
      });
    }),
  );
  return () => requests;
}

function withPage(url: URL, page: number): string {
  const next = new URL(url);
  next.searchParams.set('page', String(page));
  return next.href;
}

describe('walk bounds', () => {
  it('stops a full walk whose next page points back to itself', async () => {
    const requests = serveStarsWithNext((url) => url.href);
    server.use(userReposHandler([]));

    const result = await runFullSync(syncDeps(testDb()));

    expect(result).toMatchObject({ status: 'failed', error: { code: 'validation' } });
    expect(requests()).toBe(1);
  });

  it('stops a full walk whose pages come round again', async () => {
    const requests = serveStarsWithNext((url, page) => withPage(url, page === 2 ? 1 : 2));
    server.use(userReposHandler([]));

    const result = await runFullSync(syncDeps(testDb()));

    expect(result).toMatchObject({ status: 'failed', error: { code: 'validation' } });
    expect(requests()).toBeLessThanOrEqual(3);
  });

  it('stops a full walk at the page cap of one call', async () => {
    const requests = serveStarsWithNext((url, page) => withPage(url, page + 1));
    server.use(userReposHandler([]));

    const result = await runFullSync(syncDeps(testDb(), { maxPages: 5 }));

    expect(result).toMatchObject({ status: 'failed', error: { code: 'validation' } });
    expect(requests()).toBe(5);
  });

  it('stops an incremental walk whose next page points back to itself', async () => {
    const requests = serveStarsWithNext((url) => url.href);
    await seedState(testDb(), { ...initialSyncState('starred'), lastFullAt: SYNC_NOW_ISO });

    const result = await runIncrementalSync(syncDeps(testDb()));

    expect(result).toMatchObject({ status: 'failed', error: { code: 'validation' } });
    expect(requests()).toBe(1);
  });
});

describe('a worker stopped after the last page', () => {
  it('runs the reconcile, the high-water mark and lastFullAt on resume', async () => {
    const newest = '2026-11-01T00:00:00Z';
    await createRepoStore(testDb()).putMany([
      storedRepo(1, starredBy('run-killed', { starredAt: newest })),
      storedRepo(9001, starredBy('run-0')),
    ]);
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      phase: 'running',
      mode: 'full',
      runId: 'run-killed',
      nextUrl: null,
      checkpointAt: new Date(SYNC_NOW - 60_000).toISOString(),
    });
    const checked = starCheck();

    const result = await resumeSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(checked()).toEqual(['example-user/repo-9001']);
    expect((await loadStates(testDb())).starred).toMatchObject({
      runId: null,
      lastFullAt: SYNC_NOW_ISO,
      highWaterMark: newest,
    });
  });
});
