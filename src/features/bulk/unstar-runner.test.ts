import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { WRITE_THROTTLE_KEY } from '@/features/github-api/write-throttle';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { liveState, planFor, repoViewsOf } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { setupUnstarHarness } from '../../../tests/support/unstar';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { systemClock } from '@/shared/time/clock';
import { UNSTAR_INTERVAL_MS, runUnstar, undoUnstar } from './unstar-runner';

// T6.07, T6.13: the unstar runner checks the permission, unstars one repository a second
// (`DELETE`, serial), writes the local state of each success in its own transaction (keep as
// saved, D49, or remove), reports partial failures and stops at a refusal. Undo stars again
// with `PUT` (no body, so Content-Length 0), one a second, and gives back the same DB state; the
// star date GitHub shows is new (A9), which the preview says. From T7.23 the pace comes from the
// write bucket every GitHub write shares (github-api/write-throttle.ts), and every write reports
// its answer to it.

const testDb = setupTestDb();
const harness = setupUnstarHarness(testDb);
const { runnerDeps, starredEndpoint, unstarPlan, run } = harness;

describe('runUnstar', () => {
  it('unstars the planned repositories in order, one a second', async () => {
    starredEndpoint();

    const report = await run(true);

    expect(harness.requests().map((request) => request.name)).toEqual([
      'example-org/repo-1',
      'example-org/repo-2',
      'example-org/repo-4',
    ]);
    expect(harness.waits()).toEqual([UNSTAR_INTERVAL_MS, UNSTAR_INTERVAL_MS]);
    expect(UNSTAR_INTERVAL_MS).toBe(1000);
    const [first, second, third] = harness.requests().map((request) => request.at);
    expect([(second ?? 0) - (first ?? 0), (third ?? 0) - (second ?? 0)]).toEqual([1000, 1000]);
    expect(report).toMatchObject({
      done: [1, 2, 4],
      failed: [],
      notAttempted: [],
      stoppedBy: null,
    });
    const [entry] = await testDb().undoLog.toArray();
    expect(entry?.id).toBe(report.entryId);
    expect(entry?.label).toEqual({ action: 'unstar', count: 3, name: null, target: null });
    expect(await harness.restarIds(report.entryId)).toEqual([1, 2, 4]);
  });

  it('keeps an unstarred repository as saved, not gone (D49, T6.13)', async () => {
    starredEndpoint();

    await run(true);

    const views = await repoViewsOf(testDb());
    const view = (id: number) => views.find((candidate) => candidate.id === id);
    expect(view(1)).toMatchObject({
      status: 'active',
      sources: { starred: false, owned: false, saved: true },
      starredAt: null,
    });
    expect(view(1)?.tags.map((tag) => tag.name)).toEqual(['keep me']);
    expect(view(2)).toMatchObject({
      status: 'active',
      sources: { starred: false, owned: true, saved: false },
    });
    expect(await testDb().savedRepos.get(1)).toMatchObject({
      fullName: 'example-org/repo-1',
      nodeId: 'R_1',
      importBatchId: null,
      deletedAt: null,
    });
    expect(await testDb().savedRepos.get(2)).toBeUndefined();
  });

  it('with remove, a repository without another source leaves the library, its data kept', async () => {
    starredEndpoint();

    await run(false);

    expect(await testDb().repos.get(1)).toMatchObject({
      status: 'gone',
      sources: { starred: false, owned: false },
    });
    expect(await testDb().repos.get(2)).toMatchObject({
      status: 'active',
      sources: { owned: true },
    });
    expect(await testDb().savedRepos.count()).toBe(0);
    expect((await createRepoTagStore(testDb(), harness.deps()).listLive()).length).toBe(1);
  });

  it('reports a repository GitHub refused and goes on with the rest', async () => {
    starredEndpoint({ 'DELETE example-org/repo-2': 500 });

    const report = await run(true);

    expect(report.done).toEqual([1, 4]);
    expect(report.failed).toEqual([
      {
        repoId: 2,
        fullName: 'example-org/repo-2',
        failure: { messageKey: 'errors.bulk.unstarFailed', params: { status: 500 } },
      },
    ]);
    expect(report.stoppedBy).toBeNull();
    expect(await testDb().repos.get(2)).toMatchObject({ sources: { starred: true } });
    expect(await harness.restarIds(report.entryId)).toEqual([1, 4]);
  });

  it('stops at a 403: the token cannot unstar, so the rest is not tried', async () => {
    starredEndpoint(
      { 'DELETE example-org/repo-1': 403 },
      'Resource not accessible by personal access token',
    );

    const report = await run(true);

    expect(report).toEqual({
      entryId: null,
      done: [],
      unrecorded: [],
      notStarred: [],
      failed: [
        {
          repoId: 1,
          fullName: 'example-org/repo-1',
          failure: { messageKey: 'errors.bulk.unstarFailed', params: { status: 403 } },
        },
      ],
      notAttempted: [2, 4],
      stoppedBy: { messageKey: 'errors.bulk.noStarPermission' },
      cancelled: false,
    });
    expect(harness.requests()).toHaveLength(1);
    expect(await testDb().undoLog.count()).toBe(0);
  });

  it('refuses without the Starring write permission or a token, and sends nothing', async () => {
    const plan = await unstarPlan(true);

    const noPermission = await runUnstar(testDb(), plan, runnerDeps({ canWriteStars: false }));
    const noToken = await runUnstar(
      testDb(),
      plan,
      runnerDeps({ client: () => Promise.resolve(null) }),
    );

    expect(noPermission).toEqual({
      success: false,
      error: { code: 'no-permission', messageKey: 'errors.bulk.noStarPermission' },
    });
    expect(noToken.success ? null : noToken.error.code).toBe('no-token');
    expect(harness.requests()).toEqual([]);
  });

  it('refuses a plan that is not an unstar', async () => {
    const plan = await planFor(testDb(), { kind: 'save' }, [3]);

    const result = await runUnstar(testDb(), plan, runnerDeps());

    expect(result.success ? null : result.error.code).toBe('not-unstar');
  });

  it('takes its slots from the bucket every GitHub write shares (T7.23)', async () => {
    starredEndpoint();
    const now = harness.deps().clock.now();
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [now], pausedUntil: null, strikes: 0 },
    });

    await run(true);

    expect(harness.waits()).toEqual([1000, 1000, 1000]);
    expect((await fakeBrowser.storage.local.get(WRITE_THROTTLE_KEY))[WRITE_THROTTLE_KEY]).toEqual({
      v: 1,
      grants: [now, now + 1000, now + 2000, now + 3000],
      pausedUntil: null,
      strikes: 0,
    });
  });

  it('lets a secondary limit pause every writer, and stops as before (T7.23)', async () => {
    starredEndpoint(
      { 'DELETE example-org/repo-2': 403 },
      'You have exceeded a secondary rate limit.',
    );
    const now = harness.deps().clock.now();

    const report = await run(true);

    expect(report.done).toEqual([1]);
    expect(report.failed.map((item) => item.repoId)).toEqual([2]);
    expect(report.notAttempted).toEqual([4]);
    expect(report.stoppedBy).toEqual({ messageKey: 'errors.github.secondaryRateLimit' });
    expect(
      (await fakeBrowser.storage.local.get(WRITE_THROTTLE_KEY))[WRITE_THROTTLE_KEY],
    ).toMatchObject({ strikes: 1, pausedUntil: now + 1000 + 60_000 });
  });

  it('waits on the real timer between requests (vi fake timers)', async () => {
    starredEndpoint();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      let times: readonly number[] = [];
      server.use(
        http.delete(`${TEST_API}/user/starred/:owner/:repo`, () => {
          times = [...times, Date.now()];
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const plan = await unstarPlan(true);
      let settled = false;
      const isSettled = () => settled;
      const running = runUnstar(
        testDb(),
        plan,
        runnerDeps({ clock: systemClock, wait: undefined }),
      ).finally(() => {
        settled = true;
      });
      const step = 50;
      while (!isSettled()) {
        await vi.advanceTimersByTimeAsync(step);
        await new Promise((resolve) => setImmediate(resolve));
      }
      expect((await running).success).toBe(true);
      expect(times).toHaveLength(3);
      // The handler stamps a request when MSW reaches it, which can be one advance step after the
      // runner sent it (the CI runner saw gaps of 950 and 1000), so one step of slack is allowed.
      const least = UNSTAR_INTERVAL_MS - step;
      expect(times.slice(1).map((time, index) => time - (times[index] ?? 0))).toSatisfy(
        (gaps: readonly number[]) => gaps.every((gap) => gap >= least),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('undoUnstar', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stars again with PUT, one a second, and gives back the same state (keep)', async () => {
    starredEndpoint();
    const before = await liveState(testDb());
    const report = await run(true);
    harness.clearLog();

    const undone = await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(undone).toEqual({
      success: true,
      data: {
        restarred: [1, 2, 4],
        unrecorded: [],
        failed: [],
        stale: [],
        notAttempted: [],
        stoppedBy: null,
        cancelled: false,
      },
    });
    expect(harness.requests().map((request) => `${request.method} ${request.name}`)).toEqual([
      'PUT example-org/repo-1',
      'PUT example-org/repo-2',
      'PUT example-org/repo-4',
    ]);
    // T7.23: one bucket for every GitHub write, so the first PUT also comes a second after the
    // last DELETE.
    expect(harness.waits()).toEqual([1000, 1000, 1000]);
    expect(await liveState(testDb())).toEqual(before);
    expect(await testDb().savedRepos.get(1)).toMatchObject({
      deletedAt: expect.any(String) as string,
    });
  });

  it('gives back the same state after a remove', async () => {
    starredEndpoint();
    const before = await liveState(testDb());
    const report = await run(false);

    await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(await liveState(testDb())).toEqual(before);
  });

  it('keeps in the entry a repository GitHub would not star again', async () => {
    starredEndpoint({ 'PUT example-org/repo-4': 500 });
    const report = await run(true);

    const undone = await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(undone.success && undone.data.restarred).toEqual([1, 2]);
    expect(undone.success && undone.data.failed.map((item) => item.repoId)).toEqual([4]);
    const [entry] = await testDb().undoLog.toArray();
    expect(await harness.restarIds(report.entryId)).toEqual([4]);
    expect(entry?.label.count).toBe(1);
    expect(await testDb().repos.get(1)).toMatchObject({ sources: { starred: true } });
    expect(await testDb().repos.get(4)).toMatchObject({ sources: { starred: false } });
  });

  it('leaves a repository that was starred again since, without asking GitHub', async () => {
    starredEndpoint();
    const report = await run(false);
    const row = (await testDb().repos.get(1)) ?? sampleRepo();
    await testDb().repos.put({
      ...row,
      sources: { starred: true, owned: false },
      status: 'active',
      goneAt: null,
    });
    harness.clearLog();

    const undone = await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(undone.success && undone.data.stale).toEqual([1]);
    expect(harness.requests().map((request) => request.name)).toEqual([
      'example-org/repo-2',
      'example-org/repo-4',
    ]);
    expect(await testDb().undoLog.count()).toBe(0);
  });

  it('refuses without the permission, and an entry that is gone', async () => {
    starredEndpoint();
    const report = await run(true);

    const noPermission = await undoUnstar(
      testDb(),
      report.entryId ?? '',
      runnerDeps({ canWriteStars: false }),
    );
    const gone = await undoUnstar(testDb(), 'undo-missing', runnerDeps());

    expect(noPermission.success ? null : noPermission.error.code).toBe('no-permission');
    expect(gone.success ? null : gone.error.code).toBe('gone');
  });
});
