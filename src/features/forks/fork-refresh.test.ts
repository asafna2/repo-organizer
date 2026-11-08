// Round 3, the user's item 17 (T11.06 brought forward): the status of the viewer's own forks is
// checked at most daily (with the daily full sync) and on demand. Each check is two requests, one
// after the other; the stalest fork goes first and a run checks at most `maxForks`. A failed
// check keeps the last status; a rate limit, or a budget that runs low, ends the run quietly.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson } from '../../../tests/fixtures/corpus';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import type { ForkStatus } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { FORK_STALE_AFTER_MS, refreshForkStatus, type ForkRefreshDeps } from './fork-refresh';

const testDb = setupTestDb();
const NOW = Date.parse('2026-11-08T12:00:00.000Z');
const HOUR = 60 * 60_000;
const quiet = createLogger({ dev: false });

function ownFork(id: number, overrides: Parameters<typeof sampleRepo>[0] = {}) {
  return sampleRepo({
    id,
    nodeId: `R_fork_${String(id)}`,
    fullName: `example-user/fork-${String(id)}`,
    ownerLogin: 'example-user',
    htmlUrl: `https://github.com/example-user/fork-${String(id)}`,
    isFork: true,
    starredAt: null,
    sources: { starred: false, owned: true },
    ...overrides,
  });
}

function statusOf(id: number, fields: Partial<ForkStatus> = {}): ForkStatus {
  return {
    repoId: id,
    fullName: `example-user/fork-${String(id)}`,
    parentFullName: `example-org/fork-${String(id)}`,
    parentKey: `example-org/fork-${String(id)}`,
    state: 'identical',
    aheadBy: 0,
    behindBy: 0,
    checkedAt: new Date(NOW - 2 * HOUR).toISOString(),
    ...fields,
  };
}

/** Every fork's upstream is example-org/<same name>, behind by its id; `compare` may override. */
function serveForks(compare: (name: string) => Response | null = () => null) {
  let asked: readonly string[] = [];
  server.use(
    http.get(`${TEST_API}/repos/example-user/:name`, ({ params }) => {
      const name = String(params.name);
      asked = [...asked, `repo ${name}`];
      const parent = {
        ...restRepoJson(9, { name, full_name: `example-org/${name}` }),
        default_branch: 'main',
      };
      return HttpResponse.json(
        restRepoJson(1, {
          name,
          full_name: `example-user/${name}`,
          fork: true,
          default_branch: 'main',
          parent,
        }),
      );
    }),
    http.get(`${TEST_API}/repos/example-org/:name/compare/:basehead`, ({ params }) => {
      const name = String(params.name);
      asked = [...asked, `compare ${name}`];
      const behind = Number(name.replace('fork-', ''));
      return (
        compare(name) ??
        HttpResponse.json(
          { status: 'behind', ahead_by: 0, behind_by: behind, total_commits: 0, commits: [] },
          { headers: { 'x-ratelimit-remaining': '4000' } },
        )
      );
    }),
  );
  return () => asked;
}

function deps(overrides: Partial<ForkRefreshDeps> = {}): ForkRefreshDeps {
  return {
    db: testDb(),
    client: testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } }),
    clock: manualClock(NOW),
    logger: quiet,
    ...overrides,
  };
}

describe('refreshForkStatus', () => {
  it('checks each own fork that is due, and keeps the time of the check', async () => {
    await testDb().repos.bulkPut([
      ownFork(1),
      ownFork(2),
      ownFork(3, { isFork: false }),
      ownFork(4, { sources: { starred: true, owned: false } }),
      ownFork(5, { status: 'gone', goneAt: '2026-11-01T00:00:00.000Z' }),
    ]);
    await testDb().forkStatus.put(statusOf(2));
    const asked = serveForks();

    const result = await refreshForkStatus(deps());

    expect(asked()).toEqual(['repo fork-1', 'compare fork-1']);
    expect(await testDb().forkStatus.get(1)).toEqual(
      statusOf(1, { state: 'behind', behindBy: 1, checkedAt: new Date(NOW).toISOString() }),
    );
    expect(await testDb().forkStatus.get(2)).toEqual(statusOf(2));
    expect(result).toMatchObject({ targets: 1, checked: 1, failed: 0, stopped: false });
  });

  it('checks a fork again once the last check is a day old', async () => {
    await testDb().repos.bulkPut([ownFork(1)]);
    const old = new Date(NOW - FORK_STALE_AFTER_MS).toISOString();
    await testDb().forkStatus.put(statusOf(1, { checkedAt: old }));
    const asked = serveForks();

    await refreshForkStatus(deps());

    expect(asked()).toEqual(['repo fork-1', 'compare fork-1']);
  });

  it('checks fresh forks too when asked, or only the fork asked for', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    await testDb().forkStatus.bulkPut([statusOf(1), statusOf(2)]);
    const asked = serveForks();

    await refreshForkStatus(deps(), { force: true, repoIds: [2] });
    expect(asked()).toEqual(['repo fork-2', 'compare fork-2']);

    await refreshForkStatus(deps(), { force: true });
    expect(asked()).toHaveLength(6);
  });

  it('keeps the last status when a check fails, and goes on with the next fork', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    const old = new Date(NOW - 2 * FORK_STALE_AFTER_MS).toISOString();
    await testDb().forkStatus.put(statusOf(1, { checkedAt: old, state: 'ahead', aheadBy: 4 }));
    serveForks((name) =>
      name === 'fork-1' ? HttpResponse.json({ message: 'Server Error' }, { status: 500 }) : null,
    );

    const result = await refreshForkStatus(deps());

    expect(await testDb().forkStatus.get(1)).toEqual(
      statusOf(1, { checkedAt: old, state: 'ahead', aheadBy: 4 }),
    );
    expect(await testDb().forkStatus.get(2)).toMatchObject({ state: 'behind', behindBy: 2 });
    expect(result).toMatchObject({ checked: 1, failed: 1, stopped: false });
  });

  it('ends the run at a rate limit, and when the budget runs low', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2), ownFork(3)]);
    const limited = serveForks((name) =>
      name === 'fork-1'
        ? HttpResponse.json(
            { message: 'API rate limit exceeded' },
            {
              status: 403,
              headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' },
            },
          )
        : null,
    );

    const first = await refreshForkStatus(deps());
    expect(first).toMatchObject({ checked: 0, stopped: true });
    expect(limited()).toEqual(['repo fork-1', 'compare fork-1']);

    const low = serveForks((name) =>
      HttpResponse.json(
        { status: 'identical', ahead_by: 0, behind_by: 0, commits: [] },
        { headers: { 'x-ratelimit-remaining': name === 'fork-1' ? '100' : '4000' } },
      ),
    );
    const second = await refreshForkStatus(deps({ minRemaining: 500 }));
    expect(second).toMatchObject({ checked: 1, stopped: true });
    expect(low()).toEqual(['repo fork-1', 'compare fork-1']);
  });

  it('checks the stalest forks first, at most maxForks in a run', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2), ownFork(3)]);
    const at = (hours: number) => new Date(NOW - hours * HOUR).toISOString();
    await testDb().forkStatus.bulkPut([
      statusOf(1, { checkedAt: at(30) }),
      statusOf(2, { checkedAt: at(50) }),
    ]);
    const asked = serveForks();

    await refreshForkStatus(deps({ maxForks: 2 }));

    expect(asked()).toEqual(['repo fork-3', 'compare fork-3', 'repo fork-2', 'compare fork-2']);
  });
});
