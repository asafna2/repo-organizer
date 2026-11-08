// Round 3, the user's item 17: "Check now" in the dashboard checks the fork it names (or every own
// fork), also when the last check is fresh. Only extension pages may ask; without a token nothing
// is asked; a check already running is joined, not started twice.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson } from '../../../tests/fixtures/corpus';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { DASHBOARD_SENDER, appRouter, ask, githubSender } from '../../../tests/support/inject';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { manualClock } from '@/shared/time/clock';
import { createForkHandlers } from './fork-handlers';
import { runForkRefresh } from './fork-refresh';

const testDb = setupTestDb();
const NOW = Date.parse('2026-11-08T12:00:00.000Z');

function ownFork(id: number) {
  return sampleRepo({
    id,
    fullName: `example-user/fork-${String(id)}`,
    isFork: true,
    starredAt: null,
    sources: { starred: false, owned: true },
  });
}

function serveForks() {
  let asked: readonly string[] = [];
  server.use(
    http.get(`${TEST_API}/repos/example-user/:name`, ({ params }) => {
      const name = String(params.name);
      asked = [...asked, name];
      const parent = {
        ...restRepoJson(9, { full_name: `example-org/${name}` }),
        default_branch: 'main',
      };
      return HttpResponse.json({
        ...restRepoJson(1, { full_name: `example-user/${name}` }),
        default_branch: 'main',
        parent,
      });
    }),
    http.get(`${TEST_API}/repos/example-org/:name/compare/:basehead`, () =>
      HttpResponse.json({ status: 'identical', ahead_by: 0, behind_by: 0, commits: [] }),
    ),
  );
  return () => asked;
}

function router(db: RepoOrganizerDb, client: GitHubClient | null = testClient()) {
  return appRouter(
    createForkHandlers({ db, rest: () => Promise.resolve(client), clock: manualClock(NOW) }),
  );
}

describe('forks/refresh', () => {
  it('checks the fork asked for, fresh or not, and says how many were checked', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    await testDb().forkStatus.put({
      repoId: 1,
      fullName: 'example-user/fork-1',
      parentFullName: 'example-org/fork-1',
      parentKey: 'example-org/fork-1',
      state: 'behind',
      aheadBy: 0,
      behindBy: 3,
      checkedAt: new Date(NOW - 60_000).toISOString(),
    });
    const asked = serveForks();

    const one = await ask(router(testDb()), DASHBOARD_SENDER, 'forks/refresh', { repoId: 1 });

    expect(one).toEqual({ success: true, data: { checked: 1, failed: 0, stopped: false } });
    expect(asked()).toEqual(['fork-1']);
    expect(await testDb().forkStatus.get(1)).toMatchObject({ state: 'identical', behindBy: 0 });

    const all = await ask(router(testDb()), DASHBOARD_SENDER, 'forks/refresh', {});
    expect(all).toEqual({ success: true, data: { checked: 2, failed: 0, stopped: false } });
  });

  it('asks nothing without a token, and refuses a github.com page', async () => {
    await testDb().repos.put(ownFork(1));
    const asked = serveForks();

    expect(await ask(router(testDb(), null), DASHBOARD_SENDER, 'forks/refresh', {})).toEqual({
      success: false,
      error: 'errors.sync.noToken',
    });
    const page = await ask(
      router(testDb()),
      githubSender('/example-user/fork-1'),
      'forks/refresh',
      {},
    );
    expect(page).toMatchObject({ success: false });
    expect(asked()).toEqual([]);
  });

  it('joins a check that is still running instead of starting another', async () => {
    await testDb().repos.put(ownFork(1));
    const asked = serveForks();
    const shared = router(testDb());

    const [first, second] = await Promise.all([
      ask(shared, DASHBOARD_SENDER, 'forks/refresh', {}),
      ask(shared, DASHBOARD_SENDER, 'forks/refresh', {}),
    ]);

    expect(first).toEqual(second);
    expect(asked()).toEqual(['fork-1']);
  });

  // Code review L7 (round 3): the daily sync and "Check now" share one run in flight, whatever
  // each asked for, so the same fork is never asked twice at once.
  it('joins the run of the daily sync instead of starting a second', async () => {
    await testDb().repos.put(ownFork(1));
    const asked = serveForks();

    const sync = runForkRefresh({ db: testDb(), client: testClient(), clock: manualClock(NOW) });
    const button = ask(router(testDb()), DASHBOARD_SENDER, 'forks/refresh', { repoId: 1 });
    await Promise.all([sync, button]);

    expect(asked()).toEqual(['fork-1']);
  });
});
