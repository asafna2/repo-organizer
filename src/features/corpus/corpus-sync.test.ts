import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  restRepoJson,
  starredAtOf,
  starredItemsJson,
  storedRepo,
} from '../../../tests/fixtures/corpus';
import {
  TEST_API,
  linkHeaders,
  starredHandler,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  failOnce,
  loadStates,
  pageOf,
  requestLog,
  seedState,
  starredPageUrl,
  syncDeps,
  setupTestDb,
} from '../../../tests/support/corpus-sync';
import { initialSyncState } from '@/shared/db/schema';
import { CHECKPOINT_MAX_AGE_MS, resumeSync, runFullSync, type PageProgress } from './corpus-sync';
import { createRepoStore } from './repo-store';

const testDb = setupTestDb();

describe('runFullSync: requests and records', () => {
  it('syncs 5,000 stars with exactly 50 list requests (NFR-04)', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(5000), { onRequest: log.onRequest }),
      userReposHandler([]),
    );

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(log.pages()).toEqual(Array.from({ length: 50 }, (_, index) => index + 1));
    expect(await testDb().repos.count()).toBe(5000);
  }, 60_000);

  it('stores starred and owned repositories as one list, one record per id', async () => {
    server.use(
      starredHandler(starredItemsJson(3, { firstId: 1 })),
      userReposHandler([restRepoJson(3), restRepoJson(4, { private: true })]),
    );

    await runFullSync(syncDeps(testDb()));

    const repos = await createRepoStore(testDb()).findAll();
    expect(repos.map((repo) => [repo.id, repo.sources.starred, repo.sources.owned])).toEqual([
      [1, true, false],
      [2, true, false],
      [3, true, true],
      [4, false, true],
    ]);
    expect(repos.find((repo) => repo.id === 3)?.starredAt).toBe(starredAtOf(2));
    expect(repos.find((repo) => repo.id === 4)).toMatchObject({ isPrivate: true, starredAt: null });
  });

  it('records the completed run: high-water mark, last full sync, no checkpoint', async () => {
    server.use(starredHandler(starredItemsJson(150)), userReposHandler([restRepoJson(900)]));

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.outcomes.map((outcome) => [outcome.source, outcome.status])).toEqual([
      ['starred', 'completed'],
      ['owned', 'completed'],
    ]);
    const { starred, owned } = await loadStates(testDb());
    expect(starred).toMatchObject({
      phase: 'idle',
      mode: null,
      runId: null,
      nextUrl: null,
      checkpointAt: null,
      highWaterMark: starredAtOf(0),
      lastFullAt: SYNC_NOW_ISO,
      lastSuccessAt: SYNC_NOW_ISO,
      lastError: null,
    });
    expect(owned).toMatchObject({ phase: 'idle', lastFullAt: SYNC_NOW_ISO, highWaterMark: null });
  });

  it('reports progress after every written page', async () => {
    const onPage = vi.fn<(progress: PageProgress) => Promise<void>>(() => Promise.resolve());
    server.use(starredHandler(starredItemsJson(250)), userReposHandler([restRepoJson(900)]));

    await runFullSync(syncDeps(testDb(), { onPage }));

    const seen = onPage.mock.calls.map(([progress]) => [
      progress.source,
      progress.pages,
      progress.items,
    ]);
    expect(seen).toEqual([
      ['starred', 1, 100],
      ['starred', 2, 200],
      ['starred', 3, 250],
      ['owned', 1, 1],
    ]);
    expect(onPage.mock.calls[0]?.[0]).toMatchObject({ mode: 'full', runId: 'run-1' });
  });
});

/**
 * Owned repositories 1..count, served in the order the request asks for: oldest first by
 * `created`, or newest push first by `pushed`. Repository `pushedId` is pushed right after page 1
 * is served, so by `pushed` it jumps to page 1, which the walk has already read.
 */
function ownedReposPushedDuringWalk(count: number, pushedId: number): void {
  const ids = Array.from({ length: count }, (_, index) => index + 1);
  let pushed = false;
  server.use(
    http.get(`${TEST_API}/user/repos`, ({ request }) => {
      const url = new URL(request.url);
      const byPush = ids.toReversed();
      const order =
        url.searchParams.get('sort') !== 'pushed'
          ? ids
          : pushed
            ? [pushedId, ...byPush.filter((id) => id !== pushedId)]
            : byPush;
      const page = pageOf(request);
      pushed = pushed || page === 1;
      const slice = order.slice((page - 1) * 100, page * 100);
      return HttpResponse.json(
        slice.map((id) => restRepoJson(id)),
        { headers: linkHeaders(url, page, Math.ceil(count / 100)) },
      );
    }),
  );
}

describe('runFullSync: the owned list', () => {
  it('sees a repository pushed during the walk (a push does not reorder the list)', async () => {
    const owned = { sources: { starred: false, owned: true }, starredAt: null } as const;
    await createRepoStore(testDb()).putMany([
      storedRepo(120, { ...owned, seen: { starredRunId: null, ownedRunId: 'run-0' } }),
    ]);
    server.use(starredHandler([]));
    ownedReposPushedDuringWalk(250, 120);

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    const repos = await createRepoStore(testDb()).findAll();
    expect(repos).toHaveLength(250);
    expect(new Set(repos.map((repo) => repo.seen.ownedRunId)).size).toBe(1);
    expect(repos.find((repo) => repo.id === 120)).toMatchObject({
      status: 'active',
      sources: { owned: true },
    });
  });
});

describe('checkpoints and resume', () => {
  it('keeps the checkpoint when a page fails and resumes from the saved nextUrl', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(450), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    failOnce('/user/starred', 3, () => HttpResponse.error());

    const first = await runFullSync(syncDeps(testDb()));

    expect(first.status).toBe('failed');
    expect(first.retryAt).toBe(SYNC_NOW + 60_000);
    const checkpoint = (await loadStates(testDb())).starred;
    expect(checkpoint).toMatchObject({ phase: 'error', mode: 'full', runId: 'run-1' });
    expect(checkpoint.nextUrl).toBe(starredPageUrl(3));
    expect(checkpoint.lastError).toMatchObject({
      code: 'network',
      message: 'errors.github.network',
    });
    expect(await testDb().repos.count()).toBe(200);

    const resumed = await resumeSync(syncDeps(testDb()));

    expect(resumed.status).toBe('completed');
    expect(log.pages()).toEqual([1, 2, 3, 4, 5]);
    const repos = await createRepoStore(testDb()).findAll();
    expect(repos).toHaveLength(450);
    expect(new Set(repos.map((repo) => repo.seen.starredRunId))).toEqual(new Set(['run-1']));
  });

  it('resumes a run whose worker was stopped, from its fresh checkpoint', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(300), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      phase: 'running',
      mode: 'full',
      runId: 'run-killed',
      nextUrl: starredPageUrl(2),
      checkpointAt: new Date(SYNC_NOW - 5 * 60_000).toISOString(),
    });

    const result = await resumeSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(log.pages()).toEqual([2, 3]);
    const repos = await createRepoStore(testDb()).findAll();
    expect(repos).toHaveLength(200);
    expect(repos.every((repo) => repo.seen.starredRunId === 'run-killed')).toBe(true);
  });

  it('abandons a checkpoint older than 60 minutes and starts a new run', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(300), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      phase: 'running',
      mode: 'full',
      runId: 'run-stale',
      nextUrl: starredPageUrl(3),
      checkpointAt: new Date(SYNC_NOW - CHECKPOINT_MAX_AGE_MS - 1).toISOString(),
    });

    await runFullSync(syncDeps(testDb()));

    expect(log.pages()).toEqual([1, 2, 3]);
    const repos = await createRepoStore(testDb()).findAll();
    expect(new Set(repos.map((repo) => repo.seen.starredRunId))).toEqual(new Set(['run-1']));
  });

  it('restarts from page 1 when a saved checkpoint points off the API base', async () => {
    const log = requestLog();
    server.use(
      starredHandler(starredItemsJson(120), { onRequest: log.onRequest }),
      userReposHandler([]),
    );
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      mode: 'full',
      runId: 'run-moved',
      nextUrl: 'https://elsewhere.example.test/user/starred?page=2',
      checkpointAt: SYNC_NOW_ISO,
    });

    const result = await resumeSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(log.pages()).toEqual([1, 2]);
  });

  it('does nothing on resume when no full run is unfinished', async () => {
    const result = await resumeSync(syncDeps(testDb()));

    expect(result).toEqual({ status: 'idle', outcomes: [], retryAt: null, error: null });
  });
});
