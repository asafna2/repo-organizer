import Dexie from 'dexie';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { TEST_API, rateLimitHeaders } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  setupTestDb,
  starCheck,
  starredBy,
} from '../../../tests/support/corpus-sync';
import { answer, testClient } from '../../../tests/support/github-client';
import type { Repo } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import {
  GONE_RETENTION_MS,
  MAX_VERIFIED_REMOVALS,
  purgeGoneRepos,
  reconcileSource,
  type ReconcileDeps,
} from './reconcile';
import { createRepoStore } from './repo-store';

const testDb = setupTestDb();
const DAY_MS = 24 * 60 * 60_000;

function reconcileDeps(overrides: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    db: testDb(),
    client: testClient(),
    clock: manualClock(SYNC_NOW),
    logger: createLogger({ dev: false }),
    ...overrides,
  };
}

async function stored(id: number): Promise<Repo | null> {
  return createRepoStore(testDb()).findById(id);
}

describe('reconcileSource: starred', () => {
  it('removes the star of a repository the completed run did not see, after checking it', async () => {
    await createRepoStore(testDb()).putMany([
      storedRepo(1, starredBy('run-9')),
      storedRepo(2, starredBy('run-0')),
    ]);
    const checked = starCheck();

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result).toEqual({ candidates: 1, verified: 1, kept: 0, marked: 0, removed: 1, gone: 1 });
    expect(checked()).toEqual(['example-user/repo-2']);
    expect(await stored(1)).toEqual(storedRepo(1, starredBy('run-9')));
    expect(await stored(2)).toMatchObject({
      sources: { starred: false, owned: false },
      starredAt: null,
      status: 'gone',
      goneAt: SYNC_NOW_ISO,
    });
  });

  it('keeps an owned repository active when only its star is gone', async () => {
    await createRepoStore(testDb()).putMany([
      storedRepo(3, starredBy('run-0', { sources: { starred: true, owned: true } })),
    ]);
    starCheck();

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result.gone).toBe(0);
    expect(await stored(3)).toMatchObject({
      sources: { starred: false, owned: true },
      starredAt: null,
      status: 'active',
      goneAt: null,
    });
  });

  it('keeps a star that GitHub still confirms (a page shifted during the run)', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(4, starredBy('run-0'))]);
    starCheck(['example-user/repo-4']);

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result).toMatchObject({ candidates: 1, verified: 1, kept: 1, removed: 0 });
    expect(await stored(4)).toEqual(storedRepo(4, starredBy('run-0')));
  });

  it(`checks at most ${String(MAX_VERIFIED_REMOVALS)} candidates per run, in id order, and keeps the rest`, async () => {
    const ids = Array.from({ length: 25 }, (_, index) => 100 + index);
    await createRepoStore(testDb()).putMany(ids.map((id) => storedRepo(id, starredBy('run-0'))));
    const checked = starCheck(['example-user/repo-101']);

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(checked()).toEqual(ids.slice(0, 20).map((id) => `example-user/repo-${String(id)}`));
    // 19 checks answered 404; the 5 past the cap were missed once and wait for a second run.
    expect(result).toEqual({
      candidates: 25,
      verified: 20,
      kept: 6,
      marked: 5,
      removed: 19,
      gone: 19,
    });
    expect((await stored(101))?.sources.starred).toBe(true);
    expect((await stored(124))?.sources.starred).toBe(true);

    const second = await reconcileSource(reconcileDeps({ verifyLimit: 0 }), 'starred', 'run-10');

    expect(second).toEqual({ candidates: 6, verified: 0, kept: 1, marked: 1, removed: 5, gone: 5 });
    expect((await stored(124))?.sources.starred).toBe(false);
    expect((await stored(101))?.sources.starred).toBe(true);
  });

  it('removes at most a budget of unchecked candidates per run; later runs remove the rest', async () => {
    const ids = Array.from({ length: 60 }, (_, index) => 300 + index);
    await createRepoStore(testDb()).putMany(ids.map((id) => storedRepo(id, starredBy('run-0'))));
    const deps = reconcileDeps({ verifyLimit: 0 });

    expect(await reconcileSource(deps, 'starred', 'run-9')).toMatchObject({ removed: 0 });
    expect(await reconcileSource(deps, 'starred', 'run-10')).toMatchObject({
      candidates: 60,
      removed: MAX_VERIFIED_REMOVALS,
    });
    expect(await reconcileSource(deps, 'starred', 'run-11')).toMatchObject({
      candidates: 40,
      removed: MAX_VERIFIED_REMOVALS,
    });
  });

  it('writes a removal onto the record as it is after the checks, not a copy read before', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(2, starredBy('run-0'))]);
    server.use(
      http.get(`${TEST_API}/user/starred/:owner/:name`, async () => {
        const changed = starredBy('run-0', { description: 'Changed during the check' });
        await createRepoStore(testDb()).putMany([storedRepo(2, changed)]);
        return new HttpResponse(null, { status: 404 });
      }),
    );

    await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(await stored(2)).toMatchObject({
      description: 'Changed during the check',
      sources: { starred: false },
    });
  });

  it('keeps a candidate whose check fails, and stops checking at a rate limit', async () => {
    await createRepoStore(testDb()).putMany(
      [201, 202, 203].map((id) => storedRepo(id, starredBy('run-0'))),
    );
    let calls = 0;
    server.use(
      http.get(`${TEST_API}/user/starred/:owner/:name`, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.error()
          : answer(403, { message: 'API rate limit exceeded' }, rateLimitHeaders(0));
      }),
    );

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(calls).toBe(2);
    expect(result).toEqual({
      candidates: 3,
      verified: 2,
      kept: 3,
      marked: 3,
      removed: 0,
      gone: 0,
    });
    expect((await createRepoStore(testDb()).findAll()).every((r) => r.sources.starred)).toBe(true);
  });

  it('ignores records that are not starred', async () => {
    await createRepoStore(testDb()).putMany([
      storedRepo(5, { sources: { starred: false, owned: true }, starredAt: null }),
    ]);

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result).toEqual({ candidates: 0, verified: 0, kept: 0, marked: 0, removed: 0, gone: 0 });
  });
});

describe('reconcileSource: owned', () => {
  const owned = (id: number, runId: string, starred: boolean): Repo =>
    storedRepo(id, {
      sources: { starred, owned: true },
      seen: { starredRunId: null, ownedRunId: runId },
    });

  it('removes the owned source only when a second complete run misses the repository too', async () => {
    await createRepoStore(testDb()).putMany([
      owned(6, 'run-9', false),
      owned(7, 'run-0', false),
      owned(8, 'run-0', true),
    ]);

    const first = await reconcileSource(reconcileDeps(), 'owned', 'run-9');

    expect(first).toEqual({ candidates: 2, verified: 0, kept: 2, marked: 2, removed: 0, gone: 0 });
    expect(await stored(7)).toMatchObject({ status: 'active', sources: { owned: true } });

    const second = await reconcileSource(reconcileDeps(), 'owned', 'run-10');

    expect(second).toEqual({ candidates: 3, verified: 0, kept: 1, marked: 1, removed: 2, gone: 1 });
    expect(await stored(6)).toMatchObject({ status: 'active', sources: { owned: true } });
    expect(await stored(7)).toMatchObject({ status: 'gone', goneAt: SYNC_NOW_ISO });
    expect(await stored(8)).toMatchObject({
      status: 'active',
      sources: { starred: true, owned: false },
    });
  });

  it('marks nothing and removes nothing unchecked when the run was not clean', async () => {
    await createRepoStore(testDb()).putMany([owned(7, 'run-0', false)]);

    const unclean = { clean: false };
    await reconcileSource(reconcileDeps(), 'owned', 'run-9', unclean);
    const second = await reconcileSource(reconcileDeps(), 'owned', 'run-10', unclean);

    expect(second).toMatchObject({ candidates: 1, marked: 0, removed: 0 });
    expect(await stored(7)).toEqual(owned(7, 'run-0', false));
  });
});

describe('purgeGoneRepos', () => {
  const goneSince = (id: number, ageMs: number): Repo =>
    storedRepo(id, {
      sources: { starred: false, owned: false },
      starredAt: null,
      status: 'gone',
      goneAt: new Date(SYNC_NOW - ageMs).toISOString(),
    });

  it('deletes a gone repository without user data after 30 days, and keeps the rest', async () => {
    await createRepoStore(testDb()).putMany([
      goneSince(1, GONE_RETENTION_MS + 1),
      goneSince(2, GONE_RETENTION_MS - DAY_MS),
      goneSince(3, 90 * DAY_MS),
      storedRepo(4),
    ]);
    const hasUserData = (ids: readonly number[]) =>
      Promise.resolve(new Set(ids.filter((id) => id === 3)));

    const deleted = await purgeGoneRepos(reconcileDeps({ hasUserData }));

    expect(deleted).toBe(1);
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([2, 3, 4]);
  });

  it('counts the 30 days with the injected clock', async () => {
    const clock = manualClock(SYNC_NOW);
    await createRepoStore(testDb()).putMany([goneSince(1, 0)]);

    expect(await purgeGoneRepos(reconcileDeps({ clock }))).toBe(0);
    clock.advance(GONE_RETENTION_MS);
    expect(await purgeGoneRepos(reconcileDeps({ clock }))).toBe(1);
  });

  it('probes and deletes in one read-write transaction that also holds the user tables', async () => {
    await createRepoStore(testDb()).putMany([goneSince(1, GONE_RETENTION_MS + 1)]);
    let scope: { readonly mode: string | null; readonly stores: readonly string[] } = {
      mode: null,
      stores: [],
    };
    const hasUserData = () => {
      const transaction = Dexie.currentTransaction;
      scope = { mode: transaction.mode, stores: [...transaction.storeNames].toSorted() };
      return Promise.resolve(new Set<number>());
    };

    const deleted = await purgeGoneRepos(
      reconcileDeps({ hasUserData, userTables: [testDb().meta] }),
    );

    expect(deleted).toBe(1);
    expect(scope).toEqual({ mode: 'readwrite', stores: ['meta', 'repos'] });
  });

  it('keeps a gone repository only for a live membership in a live folder (T4.05)', async () => {
    const DELETED = { deletedAt: SYNC_NOW_ISO, updatedAt: SYNC_NOW_ISO };
    await createRepoStore(testDb()).putMany(
      [1, 2, 3].map((id) => goneSince(id, GONE_RETENTION_MS + 1)),
    );
    await testDb().folders.bulkPut([folderFixture('live'), folderFixture('deleted', DELETED)]);
    await testDb().folderItems.bulkPut([
      folderItemFixture('live', 1),
      folderItemFixture('live', 2, DELETED),
      folderItemFixture('deleted', 3),
    ]);

    // The default probe and tables: the folder probe runs inside the purge transaction.
    const deleted = await purgeGoneRepos(reconcileDeps());

    expect(deleted).toBe(2);
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([1]);
  });

  it('keeps a gone repository only for an open follow-up, not a done or deleted one (T5.05)', async () => {
    const ENDED = { snoozedUntil: null, nextFireAt: null } as const;
    const DELETED = { deletedAt: SYNC_NOW_ISO, updatedAt: SYNC_NOW_ISO, reason: null };
    await createRepoStore(testDb()).putMany(
      [1, 2, 3].map((id) => goneSince(id, GONE_RETENTION_MS + 1)),
    );
    await testDb().followUps.bulkPut([
      followUpFixture(1),
      followUpFixture(2, { ...ENDED, status: 'done' }),
      followUpFixture(3, { ...ENDED, ...DELETED }),
    ]);

    // The default probe and tables: the follow-up probe runs inside the purge transaction.
    const deleted = await purgeGoneRepos(reconcileDeps());

    expect(deleted).toBe(2);
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([1]);
  });
});
