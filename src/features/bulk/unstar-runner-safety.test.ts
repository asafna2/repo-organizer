import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { planFor } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { setupUnstarHarness, starredRepo } from '../../../tests/support/unstar';
import { SYNC_LOCK_KEY, createSyncLock } from '@/features/corpus/sync-lock';
import type { Repo } from '@/shared/db/types';
import { runUnstar, undoUnstar } from './unstar-runner';

// Phase 6 logic review: an unstar run never loses track of what GitHub did. A local write that
// fails after a DELETE stops the run and names the repository (H1); a cancel never cuts a write
// short, and a write whose answer was lost is settled by asking GitHub (M1); a repository that is
// no longer starred is left alone, and only one run or undo goes at a time (M2); a 403 for one
// repository stops the run only while no write went through (L2).

const testDb = setupTestDb();
const harness = setupUnstarHarness(testDb);
const { runnerDeps, starredEndpoint, run } = harness;

const GONE_AT = '2026-11-03T09:00:00.000Z';

async function markUnstarred(id: number): Promise<void> {
  const row = (await testDb().repos.get(id)) as Repo;
  await testDb().repos.put({
    ...row,
    sources: { ...row.sources, starred: false },
    starredAt: null,
    status: row.sources.owned ? 'active' : 'gone',
    goneAt: row.sources.owned ? null : GONE_AT,
  });
}

describe('runUnstar: a local write that fails after GitHub unstarred (review H1)', () => {
  it('stops at the first local failure and reports the repository as unrecorded', async () => {
    starredEndpoint();
    vi.spyOn(testDb().undoLog, 'put').mockRejectedValue(new Error('QuotaExceededError'));

    const report = await run(true);

    expect(report).toMatchObject({
      entryId: null,
      done: [],
      unrecorded: [1],
      failed: [],
      notAttempted: [2, 4],
      stoppedBy: { messageKey: 'errors.userData.storage' },
      cancelled: false,
    });
    expect(harness.writes()).toEqual(['DELETE example-org/repo-1']);
    expect(await testDb().repos.get(1)).toMatchObject({ sources: { starred: true } });
    expect(await testDb().savedRepos.get(1)).toBeUndefined();
  });
});

describe('runUnstar: a cancel never cuts a write short (review M1)', () => {
  it('records a DELETE that was on its way when the user cancelled, then stops', async () => {
    const controller = new AbortController();
    server.use(
      http.delete(`${TEST_API}/user/starred/:owner/:repo`, () => {
        controller.abort();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const report = await run(true, { signal: controller.signal });

    expect(report).toMatchObject({
      done: [1],
      failed: [],
      notAttempted: [2, 4],
      stoppedBy: null,
      cancelled: true,
    });
    expect(await harness.restarIds(report.entryId)).toEqual([1]);
    expect(await testDb().savedRepos.get(1)).toMatchObject({ deletedAt: null });
  });

  it('sends nothing more once the user cancels during the wait between requests', async () => {
    starredEndpoint();
    const controller = new AbortController();

    const report = await run(true, {
      signal: controller.signal,
      wait: () => {
        controller.abort();
        return Promise.resolve();
      },
    });

    expect(harness.writes()).toEqual(['DELETE example-org/repo-1']);
    expect(report).toMatchObject({
      done: [1],
      failed: [],
      notAttempted: [2, 4],
      stoppedBy: null,
      cancelled: true,
    });
  });
});

describe('runUnstar: a DELETE whose answer was lost (review M1)', () => {
  it('asks GitHub whether the star is still there, and records a DELETE that went through', async () => {
    starredEndpoint({ 'DELETE example-org/repo-1': 'network', 'GET example-org/repo-1': 404 });

    const report = await run(true);

    expect(report).toMatchObject({ done: [1, 2, 4], failed: [], stoppedBy: null });
    expect(await testDb().repos.get(1)).toMatchObject({ sources: { starred: false } });
    expect(await harness.restarIds(report.entryId)).toEqual([1, 2, 4]);
  });

  it('reports a DELETE that did not go through, and goes on', async () => {
    starredEndpoint({ 'DELETE example-org/repo-1': 'network' });

    const report = await run(true);

    expect(report.done).toEqual([2, 4]);
    expect(report.failed).toEqual([
      {
        repoId: 1,
        fullName: 'example-org/repo-1',
        failure: { messageKey: 'errors.saved.network' },
      },
    ]);
    expect(report.stoppedBy).toBeNull();
    expect(await testDb().repos.get(1)).toMatchObject({ sources: { starred: true } });
  });

  it('reports a repository GitHub cannot reach under its name (renamed), and goes on', async () => {
    starredEndpoint({
      'DELETE example-org/repo-1': 'network',
      'GET example-org/repo-1': 'network',
    });

    const report = await run(true);

    expect(report.done).toEqual([2, 4]);
    expect(report.failed).toEqual([
      {
        repoId: 1,
        fullName: 'example-org/repo-1',
        failure: { messageKey: 'errors.bulk.repoMoved' },
      },
    ]);
    expect(report.stoppedBy).toBeNull();
  });

  it('stops when GitHub cannot be reached at all: the outcome is unknown', async () => {
    starredEndpoint({
      'DELETE example-org/repo-1': 'network',
      'GET example-org/repo-1': 'network',
      'GET /rate_limit': 'network',
    });

    const report = await run(true);

    expect(report).toMatchObject({
      done: [],
      failed: [
        {
          repoId: 1,
          fullName: 'example-org/repo-1',
          failure: { messageKey: 'errors.bulk.outcomeUnknown' },
        },
      ],
      notAttempted: [2, 4],
      stoppedBy: { messageKey: 'errors.github.network' },
    });
  });
});

describe('runUnstar: a plan that went stale (review M2)', () => {
  it('sends no DELETE for a repository that is no longer starred here', async () => {
    starredEndpoint();
    const plan = await harness.unstarPlan(true);
    await markUnstarred(4);

    const result = await runUnstar(testDb(), plan, runnerDeps());

    expect(result.success && result.data).toMatchObject({ done: [1, 2], notStarred: [4] });
    expect(harness.writes()).toEqual(['DELETE example-org/repo-1', 'DELETE example-org/repo-2']);
    expect(await testDb().repos.get(4)).toMatchObject({ status: 'gone', goneAt: GONE_AT });
    expect(await testDb().savedRepos.get(4)).toBeUndefined();
    expect(await harness.restarIds(result.success ? result.data.entryId : null)).toEqual([1, 2]);
  });

  it('writes nothing when the star went away while the DELETE was on its way', async () => {
    server.use(
      http.delete(`${TEST_API}/user/starred/:owner/:repo`, async ({ params }) => {
        if (params.repo === 'repo-1') {
          await markUnstarred(1);
        }
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const report = await run(true);

    expect(report).toMatchObject({ done: [2, 4], notStarred: [1] });
    expect(await testDb().repos.get(1)).toMatchObject({ status: 'gone', goneAt: GONE_AT });
    expect(await testDb().savedRepos.get(1)).toBeUndefined();
    expect(await harness.restarIds(report.entryId)).toEqual([2, 4]);
  });
});

describe('one unstar run or undo at a time (review M2)', () => {
  it('refuses a second run while one is running, and sends each DELETE once', async () => {
    starredEndpoint();
    const plan = await harness.unstarPlan(true);

    const results = await Promise.all([
      runUnstar(testDb(), plan, runnerDeps()),
      runUnstar(testDb(), plan, runnerDeps()),
    ]);

    expect(results.map((result) => (result.success ? 'ran' : result.error.code))).toEqual([
      'ran',
      'busy',
    ]);
    expect(results[1]).toEqual({
      success: false,
      error: { code: 'busy', messageKey: 'errors.bulk.busy' },
    });
    expect(harness.writes()).toHaveLength(3);
  });

  it('refuses an undo while a run holds the storage lease of another tab', async () => {
    starredEndpoint();
    const report = await run(true);
    const tab = (owner: string) =>
      createSyncLock({
        name: 'bulk-stars',
        key: 'bulk.lock',
        locks: null,
        storage: fakeBrowser.storage.local,
        owner,
        settle: () => Promise.resolve(),
      });
    harness.clearLog();

    const held = await tab('tab-1').runExclusive(async () => ({
      undone: await undoUnstar(testDb(), report.entryId ?? '', runnerDeps({ lock: tab('tab-2') })),
      corpusLease: await fakeBrowser.storage.local.get(SYNC_LOCK_KEY),
      bulkLease: await fakeBrowser.storage.local.get('bulk.lock'),
    }));

    expect(held.acquired && held.value.undone).toEqual({
      success: false,
      error: { code: 'busy', messageKey: 'errors.bulk.busy' },
    });
    expect(held.acquired && held.value.corpusLease).toEqual({});
    expect(held.acquired && held.value.bulkLease).toMatchObject({
      'bulk.lock': { owner: 'tab-1' },
    });
    expect(harness.writes()).toEqual([]);
  });
});

describe('runUnstar: a 403 for one repository (review L2)', () => {
  it('goes on after a 403 once a DELETE went through in this run', async () => {
    starredEndpoint({ 'DELETE example-org/repo-2': 403 }, 'Repository access blocked');

    const report = await run(true);

    expect(report.done).toEqual([1, 4]);
    expect(report.failed).toEqual([
      {
        repoId: 2,
        fullName: 'example-org/repo-2',
        failure: { messageKey: 'errors.bulk.unstarFailed', params: { status: 403 } },
      },
    ]);
    expect(report.stoppedBy).toBeNull();
  });

  it('stops after three refusals in a row: the permission is gone', async () => {
    await testDb().repos.bulkPut([5, 6, 7, 8].map((id) => starredRepo(id)));
    starredEndpoint(
      Object.fromEntries([5, 6, 7].map((id) => [`DELETE example-org/repo-${String(id)}`, 403])),
    );
    const plan = await planFor(testDb(), { kind: 'unstar', keepSaved: true }, [1, 5, 6, 7, 8]);

    const result = await runUnstar(testDb(), plan, runnerDeps());

    expect(result.success && result.data).toMatchObject({
      done: [1],
      notAttempted: [8],
      stoppedBy: { messageKey: 'errors.bulk.noStarPermission' },
    });
    expect(result.success && result.data.failed.map((item) => item.repoId)).toEqual([5, 6, 7]);
  });
});
