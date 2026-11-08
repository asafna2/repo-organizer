// Security review LOW-3 and code review L4, L6 (round 3): one bad fork no longer blocks every run.
// A redirect (a renamed fork), a timeout or a throw fails only that fork, which keeps its last
// status, gets an attempt time and goes to the back of the next run; three network failures in a
// row still end the run (an offline machine). A 404 compare or a failed answer still says how
// much of GitHub's window is left, so the stop below the floor holds after them too. The status
// rows of repositories that are no longer own forks are pruned.
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { FORK_NOW as NOW, HOUR, ownFork, serveForks, statusOf } from '../../../tests/support/forks';
import { testClient } from '../../../tests/support/github-client';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { refreshForkStatus, type ForkRefreshDeps } from './fork-refresh';

const testDb = setupTestDb();
const quiet = createLogger({ dev: false });

function deps(overrides: Partial<ForkRefreshDeps> = {}): ForkRefreshDeps {
  return {
    db: testDb(),
    client: testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } }),
    clock: manualClock(NOW),
    logger: quiet,
    ...overrides,
  };
}

/** A renamed fork answers with a redirect, which the client refuses (`redirect: 'error'`). */
const moved = () =>
  new HttpResponse(null, {
    status: 301,
    headers: { location: 'https://elsewhere.example.test/repos/example-org/moved' },
  });

const at = (hours: number) => new Date(NOW - hours * HOUR).toISOString();

describe('refreshForkStatus when a fork fails', () => {
  it('fails only the fork whose compare is redirected, and goes on with the next', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    const asked = serveForks({ compare: (name) => (name === 'fork-1' ? moved() : null) });

    const result = await refreshForkStatus(deps());

    expect(asked()).toEqual(['repo fork-1', 'compare fork-1', 'repo fork-2', 'compare fork-2']);
    expect(await testDb().forkStatus.get(2)).toMatchObject({ state: 'behind', behindBy: 2 });
    expect(result).toMatchObject({ targets: 2, checked: 1, failed: 1, stopped: false });
  });

  it('fails only the fork whose check throws', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    // A lone surrogate passes the branch rule, and encodeURIComponent throws on it.
    serveForks({ branch: (name) => (name === 'fork-1' ? 'topic-\ud800' : 'main') });

    const result = await refreshForkStatus(deps());

    expect(await testDb().forkStatus.get(2)).toMatchObject({ state: 'behind', behindBy: 2 });
    expect(result).toMatchObject({ targets: 2, checked: 1, failed: 1, stopped: false });
  });

  it('puts a fork that failed at the back of the next run, and keeps its last status', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    await testDb().forkStatus.bulkPut([
      statusOf(1, { checkedAt: at(50), state: 'ahead', aheadBy: 4 }),
      statusOf(2, { checkedAt: at(30) }),
    ]);
    const asked = serveForks({
      compare: (name) =>
        name === 'fork-1' ? HttpResponse.json({ message: 'Server Error' }, { status: 500 }) : null,
    });

    await refreshForkStatus(deps({ maxForks: 1 }), { force: true });
    expect(await testDb().forkStatus.get(1)).toEqual({
      ...statusOf(1, { checkedAt: at(50), state: 'ahead', aheadBy: 4 }),
      attemptedAt: at(0),
    });
    await refreshForkStatus(deps({ maxForks: 1 }), { force: true });

    expect(asked()).toEqual(['repo fork-1', 'compare fork-1', 'repo fork-2', 'compare fork-2']);
  });

  it('ends the run after three network failures in a row', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2), ownFork(3), ownFork(4)]);
    const asked = serveForks({ compare: () => moved() });

    const result = await refreshForkStatus(deps());

    expect(asked().filter((line) => line.startsWith('compare'))).toEqual([
      'compare fork-1',
      'compare fork-2',
      'compare fork-3',
    ]);
    expect(result).toMatchObject({ checked: 0, failed: 3, stopped: true });
  });
});

describe('refreshForkStatus and the requests left', () => {
  it('reads them from a compare GitHub could not make (404)', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    const asked = serveForks({
      compare: () =>
        HttpResponse.json(
          { message: 'Not Found' },
          { status: 404, headers: { 'x-ratelimit-remaining': '100' } },
        ),
    });

    const result = await refreshForkStatus(deps({ minRemaining: 500 }));

    expect(result).toMatchObject({ checked: 1, stopped: true });
    expect(asked()).toEqual(['repo fork-1', 'compare fork-1']);
    expect(await testDb().forkStatus.get(1)).toMatchObject({
      state: null,
      parentFullName: 'example-org/fork-1',
    });
  });

  it('reads them from a failed check too', async () => {
    await testDb().repos.bulkPut([ownFork(1), ownFork(2)]);
    const asked = serveForks({
      compare: () =>
        HttpResponse.json(
          { message: 'Server Error' },
          { status: 500, headers: { 'x-ratelimit-remaining': '100' } },
        ),
    });

    const result = await refreshForkStatus(deps({ minRemaining: 500 }));

    expect(result).toMatchObject({ checked: 0, failed: 1, stopped: true });
    expect(asked()).toEqual(['repo fork-1', 'compare fork-1']);
  });
});

describe('refreshForkStatus and rows of other repositories', () => {
  it('drops the status of a repository that is no longer an own fork', async () => {
    await testDb().repos.bulkPut([
      ownFork(1),
      ownFork(2, { isFork: false }),
      ownFork(3, { sources: { starred: true, owned: false } }),
    ]);
    await testDb().forkStatus.bulkPut([statusOf(1), statusOf(2), statusOf(3), statusOf(4)]);
    serveForks();

    await refreshForkStatus(deps());

    expect((await testDb().forkStatus.toArray()).map((row) => row.repoId)).toEqual([1]);
  });
});
