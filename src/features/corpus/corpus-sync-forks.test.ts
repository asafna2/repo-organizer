import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson, starredItemsJson } from '../../../tests/fixtures/corpus';
import {
  TEST_API,
  starredHandler,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { SYNC_NOW_ISO, setupTestDb, syncDeps } from '../../../tests/support/corpus-sync';
import { runFullSync, runIncrementalSync } from './corpus-sync';

// Round 3, the user's item 17 (T11.06 brought forward): the status of the viewer's own forks is
// checked with the daily full sync, after its sources completed; an incremental sync checks none.
const testDb = setupTestDb();
const FORK = restRepoJson(910, {
  name: 'tool',
  full_name: 'example-user/tool',
  fork: true,
  default_branch: 'main',
});

function serveForkApi() {
  let asked = 0;
  server.use(
    http.get(`${TEST_API}/repos/example-user/tool`, () => {
      asked += 1;
      const parent = {
        ...restRepoJson(911, { full_name: 'example-org/tool' }),
        default_branch: 'main',
      };
      return HttpResponse.json({ ...FORK, parent });
    }),
    http.get(`${TEST_API}/repos/example-org/tool/compare/:basehead`, () =>
      HttpResponse.json({ status: 'behind', ahead_by: 0, behind_by: 4, commits: [] }),
    ),
  );
  return () => asked;
}

describe('the fork status check in the full sync', () => {
  it('checks the own forks after a full sync, with the time of the check', async () => {
    server.use(starredHandler(starredItemsJson(1)), userReposHandler([FORK, restRepoJson(912)]));
    serveForkApi();

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(await testDb().forkStatus.toArray()).toEqual([
      {
        repoId: 910,
        fullName: 'example-user/tool',
        parentFullName: 'example-org/tool',
        parentKey: 'example-org/tool',
        state: 'behind',
        aheadBy: 0,
        behindBy: 4,
        checkedAt: SYNC_NOW_ISO,
      },
    ]);
  });

  it('checks no fork in an incremental sync after a recent full one', async () => {
    server.use(starredHandler(starredItemsJson(1)), userReposHandler([FORK]));
    const asked = serveForkApi();
    await runFullSync(syncDeps(testDb()));
    await testDb().forkStatus.clear();

    await runIncrementalSync(syncDeps(testDb()));

    expect(asked()).toBe(1);
    expect(await testDb().forkStatus.count()).toBe(0);
  });
});
