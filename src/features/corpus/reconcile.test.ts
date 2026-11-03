import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson, starredItemsJson, storedRepo } from '../../../tests/fixtures/corpus';
import {
  TEST_API,
  rateLimitHeaders,
  starredHandler,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  failOnce,
  setupTestDb,
  syncDeps,
} from '../../../tests/support/corpus-sync';
import { answer, testClient } from '../../../tests/support/github-client';
import { seedUserData, testStoreDeps } from '../../../tests/support/user-data';
import { createNoteStore } from '@/features/notes/note-store';
import { createSavedStore } from '@/features/saved/saved-store';
import type { Repo } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { resumeSync, runFullSync } from './corpus-sync';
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

function starredBy(runId: string, overrides: Partial<Repo> = {}): Partial<Repo> {
  return {
    sources: { starred: true, owned: false },
    seen: { starredRunId: runId, ownedRunId: null },
    starredAt: '2026-10-01T00:00:00Z',
    ...overrides,
  };
}

/** Answers the per-repository star check: 204 for the names in `starred`, else 404. */
function starCheck(starred: readonly string[] = []) {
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

    expect(result).toEqual({ candidates: 1, verified: 1, kept: 0, removed: 1, gone: 1 });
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

  it(`checks at most ${String(MAX_VERIFIED_REMOVALS)} removals per run, in id order`, async () => {
    const ids = Array.from({ length: 25 }, (_, index) => 100 + index);
    await createRepoStore(testDb()).putMany(ids.map((id) => storedRepo(id, starredBy('run-0'))));
    const checked = starCheck(['example-user/repo-101']);

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(checked()).toEqual(ids.slice(0, 20).map((id) => `example-user/repo-${String(id)}`));
    expect(result).toEqual({ candidates: 25, verified: 20, kept: 1, removed: 24, gone: 24 });
    expect((await stored(101))?.sources.starred).toBe(true);
    expect((await stored(124))?.sources.starred).toBe(false);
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
    expect(result).toEqual({ candidates: 3, verified: 2, kept: 3, removed: 0, gone: 0 });
    expect((await createRepoStore(testDb()).findAll()).every((r) => r.sources.starred)).toBe(true);
  });

  it('ignores records that are not starred', async () => {
    await createRepoStore(testDb()).putMany([
      storedRepo(5, { sources: { starred: false, owned: true }, starredAt: null }),
    ]);

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result).toEqual({ candidates: 0, verified: 0, kept: 0, removed: 0, gone: 0 });
  });
});

describe('reconcileSource: owned', () => {
  it('removes the owned source without star checks and marks unstarred repos gone', async () => {
    const owned = (id: number, runId: string, starred: boolean): Repo =>
      storedRepo(id, {
        sources: { starred, owned: true },
        seen: { starredRunId: null, ownedRunId: runId },
      });
    await createRepoStore(testDb()).putMany([
      owned(6, 'run-9', false),
      owned(7, 'run-0', false),
      owned(8, 'run-0', true),
    ]);

    const result = await reconcileSource(reconcileDeps(), 'owned', 'run-9');

    expect(result).toEqual({ candidates: 2, verified: 0, kept: 0, removed: 2, gone: 1 });
    expect(await stored(6)).toMatchObject({ status: 'active', sources: { owned: true } });
    expect(await stored(7)).toMatchObject({ status: 'gone', goneAt: SYNC_NOW_ISO });
    expect(await stored(8)).toMatchObject({
      status: 'active',
      sources: { starred: true, owned: false },
    });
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
});

describe('reconcile and saved repositories (FR-19)', () => {
  // A repository is saved while it has no source; it can be starred or owned later, outside the
  // extension (on github.com), and then lose that source again.
  async function saveRepo(id: number): Promise<void> {
    const saved = createSavedStore(testDb(), testStoreDeps(testDb()));
    await saved.save({ repoId: id, nodeId: null, fullName: `example-user/repo-${String(id)}` });
  }

  it('keeps a saved repository active when it leaves the starred list', async () => {
    await saveRepo(11);
    await createRepoStore(testDb()).putMany([storedRepo(11, starredBy('run-0'))]);
    starCheck();

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result).toMatchObject({ removed: 1, gone: 0 });
    expect(await stored(11)).toMatchObject({
      sources: { starred: false, owned: false },
      starredAt: null,
      status: 'active',
      goneAt: null,
    });
  });

  it('keeps a saved repository active when it leaves the owned list', async () => {
    await saveRepo(12);
    await createRepoStore(testDb()).putMany([
      storedRepo(12, {
        sources: { starred: false, owned: true },
        seen: { starredRunId: null, ownedRunId: 'run-0' },
        starredAt: null,
      }),
    ]);

    await reconcileSource(reconcileDeps(), 'owned', 'run-9');

    expect(await stored(12)).toMatchObject({ status: 'active', sources: { owned: false } });
  });

  it('marks a repository gone when it was saved once but is not saved now', async () => {
    await saveRepo(13);
    await createSavedStore(testDb()).remove(13);
    await createRepoStore(testDb()).putMany([storedRepo(13, starredBy('run-0'))]);
    starCheck();

    await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(await stored(13)).toMatchObject({ status: 'gone', goneAt: SYNC_NOW_ISO });
  });

  it('asks an injected saved probe when one is given', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(14, starredBy('run-0'))]);
    starCheck();
    const isSaved = (ids: readonly number[]) => Promise.resolve(new Set(ids));

    await reconcileSource(reconcileDeps({ isSaved }), 'starred', 'run-9');

    expect(await stored(14)).toMatchObject({ status: 'active' });
  });
});

describe('purgeGoneRepos with the user data of Phase 3', () => {
  it('keeps gone repositories with a tag, a note, a link or a saved state by default', async () => {
    const expired = new Date(SYNC_NOW - GONE_RETENTION_MS - DAY_MS).toISOString();
    await createRepoStore(testDb()).putMany(
      [1, 2, 3, 4, 5, 6].map((id) =>
        storedRepo(id, {
          sources: { starred: false, owned: false },
          starredAt: null,
          status: 'gone',
          goneAt: expired,
        }),
      ),
    );
    await seedUserData(testDb());

    const deleted = await purgeGoneRepos(reconcileDeps());

    expect(deleted).toBe(2);
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([
      1, 2, 3, 4,
    ]);
  });
});

describe('reconcile inside the full sync', () => {
  it('keeps a saved repository and one with a note through a full sync, with no probe passed', async () => {
    const expired = new Date(SYNC_NOW - GONE_RETENTION_MS - DAY_MS).toISOString();
    await createSavedStore(testDb()).save({
      repoId: 9200,
      nodeId: null,
      fullName: 'example-user/repo-9200',
    });
    await createRepoStore(testDb()).putMany([
      storedRepo(9200, starredBy('run-0')),
      storedRepo(9300, {
        sources: { starred: false, owned: false },
        starredAt: null,
        status: 'gone',
        goneAt: expired,
      }),
    ]);
    await createNoteStore(testDb()).save(9300, 'keep this one');
    server.use(starredHandler(starredItemsJson(1)), userReposHandler([]));
    starCheck();

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(await stored(9200)).toMatchObject({ status: 'active', sources: { starred: false } });
    expect(await stored(9300)).toMatchObject({ status: 'gone' });
  });

  it('records removals only after a complete run, never after an interrupted one', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(9001, starredBy('run-0'))]);
    server.use(starredHandler(starredItemsJson(250)), userReposHandler([]));
    failOnce('/user/starred', 2, () => HttpResponse.error());
    const checked = starCheck();

    const interrupted = await runFullSync(syncDeps(testDb()));

    expect(interrupted.status).toBe('failed');
    expect((await stored(9001))?.sources.starred).toBe(true);
    expect(checked()).toEqual([]);

    const completed = await resumeSync(syncDeps(testDb()));

    expect(completed.status).toBe('completed');
    expect(checked()).toEqual(['example-user/repo-9001']);
    expect(await stored(9001)).toMatchObject({ status: 'gone', sources: { starred: false } });
  });

  it('purges gone repositories when a full sync completes', async () => {
    await createRepoStore(testDb()).putMany([
      storedRepo(9100, {
        status: 'gone',
        goneAt: new Date(SYNC_NOW - GONE_RETENTION_MS - 1).toISOString(),
        sources: { starred: false, owned: false },
        starredAt: null,
      }),
    ]);
    server.use(starredHandler(starredItemsJson(1)), userReposHandler([restRepoJson(900)]));

    await runFullSync(syncDeps(testDb()));

    expect(await stored(9100)).toBeNull();
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([1, 900]);
  });
});
