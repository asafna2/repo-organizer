import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { liveState, planFor, repoViewsOf } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { testStoreDeps, type TestStoreDeps } from '../../../tests/support/user-data';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import { systemClock } from '@/shared/time/clock';
import { UNSTAR_INTERVAL_MS, runUnstar, undoUnstar, type UnstarDeps } from './unstar-runner';

// T6.07, T6.13: the unstar runner checks the permission, unstars one repository a second
// (`DELETE`, serial), writes the local state of each success in its own transaction (keep as
// saved, D49, or remove), reports partial failures and stops at a refusal. Undo stars again
// with `PUT` (no body, so Content-Length 0), one a second, and gives back the same DB state; the
// star date GitHub shows is new (A9), which the preview says.

const testDb = setupTestDb();
let deps: TestStoreDeps;
let waits: readonly number[] = [];
let requests: readonly { readonly method: string; readonly name: string; readonly at: number }[] =
  [];

const STARRED_AT = '2026-09-01T10:00:00.000Z';

function runnerDeps(overrides: Partial<UnstarDeps> = {}): UnstarDeps {
  return {
    ...deps,
    client: () => Promise.resolve(testClient()),
    canWriteStars: true,
    wait: (ms) => {
      waits = [...waits, ms];
      deps.clock.advance(ms);
      return Promise.resolve();
    },
    ...overrides,
  };
}

/** Answers DELETE and PUT on the starred endpoint: 204, or `status` for the named repositories. */
function starredEndpoint(failures: Readonly<Record<string, number>> = {}, body = 'Server error') {
  const answer =
    (method: string) =>
    async ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
      const name = `${String(params.owner)}/${String(params.repo)}`;
      requests = [...requests, { method, name, at: deps.clock.now() }];
      expect(await request.text()).toBe('');
      const status = failures[`${method} ${name}`];
      return status === undefined
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json({ message: body }, { status });
    };
  server.use(
    http.delete(`${TEST_API}/user/starred/:owner/:repo`, answer('DELETE')),
    http.put(`${TEST_API}/user/starred/:owner/:repo`, answer('PUT')),
  );
}

async function unstarPlan(keepSaved: boolean) {
  return planFor(testDb(), { kind: 'unstar', keepSaved }, [1, 2, 3, 4]);
}

async function run(keepSaved: boolean, overrides: Partial<UnstarDeps> = {}) {
  const result = await runUnstar(testDb(), await unstarPlan(keepSaved), runnerDeps(overrides));
  if (!result.success) {
    throw new Error(`Expected a run, got ${result.error.code}.`);
  }
  return result.data;
}

beforeEach(async () => {
  deps = testStoreDeps(testDb());
  waits = [];
  requests = [];
  const repo = (id: number, extra: Parameters<typeof sampleRepo>[0] = {}) =>
    sampleRepo({
      id,
      nodeId: `R_${String(id)}`,
      fullName: `example-org/repo-${String(id)}`,
      starredAt: STARRED_AT,
      ...extra,
    });
  await testDb().repos.bulkPut([
    repo(1),
    repo(2, { sources: { starred: true, owned: true } }),
    repo(3, { sources: { starred: false, owned: false }, starredAt: null }),
    repo(4),
  ]);
  const tag = await createTagStore(testDb(), deps).create('keep me');
  await createRepoTagStore(testDb(), deps).add(1, tag.success ? tag.data.id : '');
});

describe('runUnstar', () => {
  it('unstars the planned repositories in order, one a second', async () => {
    starredEndpoint();

    const report = await run(true);

    expect(requests.map((request) => request.name)).toEqual([
      'example-org/repo-1',
      'example-org/repo-2',
      'example-org/repo-4',
    ]);
    expect(waits).toEqual([UNSTAR_INTERVAL_MS, UNSTAR_INTERVAL_MS]);
    expect(UNSTAR_INTERVAL_MS).toBe(1000);
    const [first, second, third] = requests.map((request) => request.at);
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
    expect(entry?.restar.map((item) => item.repoId)).toEqual([1, 2, 4]);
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
    expect((await createRepoTagStore(testDb(), deps).listLive()).length).toBe(1);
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
    const [entry] = await testDb().undoLog.toArray();
    expect(entry?.restar.map((item) => item.repoId)).toEqual([1, 4]);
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
      failed: [
        {
          repoId: 1,
          fullName: 'example-org/repo-1',
          failure: { messageKey: 'errors.bulk.unstarFailed', params: { status: 403 } },
        },
      ],
      notAttempted: [2, 4],
      stoppedBy: { messageKey: 'errors.bulk.noStarPermission' },
    });
    expect(requests).toHaveLength(1);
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
    expect(requests).toEqual([]);
  });

  it('refuses a plan that is not an unstar', async () => {
    const plan = await planFor(testDb(), { kind: 'save' }, [3]);

    const result = await runUnstar(testDb(), plan, runnerDeps());

    expect(result.success ? null : result.error.code).toBe('not-unstar');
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
      while (!isSettled()) {
        await vi.advanceTimersByTimeAsync(50);
        await new Promise((resolve) => setImmediate(resolve));
      }
      expect((await running).success).toBe(true);
      expect(times).toHaveLength(3);
      expect(times.slice(1).map((time, index) => time - (times[index] ?? 0))).toSatisfy(
        (gaps: readonly number[]) => gaps.every((gap) => gap >= UNSTAR_INTERVAL_MS),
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
    requests = [];
    waits = [];

    const undone = await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(undone).toEqual({
      success: true,
      data: { restarred: [1, 2, 4], failed: [], stale: [], notAttempted: [], stoppedBy: null },
    });
    expect(requests.map((request) => `${request.method} ${request.name}`)).toEqual([
      'PUT example-org/repo-1',
      'PUT example-org/repo-2',
      'PUT example-org/repo-4',
    ]);
    expect(waits).toEqual([1000, 1000]);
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
    expect(entry?.restar.map((item) => item.repoId)).toEqual([4]);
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
    requests = [];

    const undone = await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(undone.success && undone.data.stale).toEqual([1]);
    expect(requests.map((request) => request.name)).toEqual([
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
