import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { setupUnstarHarness } from '../../../tests/support/unstar';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { undoUnstar } from './unstar-runner';

// Phase 6 logic review, the undo of an unstar: a local write that fails after a PUT stops the undo
// and names the repository (H1); a cancel never cuts a PUT short, and a PUT whose answer was lost
// is settled by asking GitHub (M1); the PUT goes to the row's current name, and a repository
// GitHub cannot reach under its name is reported on its own (L2); a row the settle leaves without
// a source turns gone (L3).

const testDb = setupTestDb();
const harness = setupUnstarHarness(testDb);
const { runnerDeps, starredEndpoint, run } = harness;

/** Every read-write transaction of `db` fails from now on, as on a full disk. */
function failWrites(db: RepoOrganizerDb): void {
  const original = db.transaction.bind(db) as (...args: readonly unknown[]) => Promise<unknown>;
  const spy = vi.spyOn(db as unknown as { transaction: typeof original }, 'transaction');
  spy.mockImplementation((...args) =>
    args[0] === 'rw' ? Promise.reject(new Error('QuotaExceededError')) : original(...args),
  );
}

async function unstarred(keepSaved = true): Promise<string> {
  starredEndpoint();
  const report = await run(keepSaved);
  harness.clearLog();
  return report.entryId ?? '';
}

describe('undoUnstar: a local write that fails after GitHub starred again (review H1)', () => {
  it('stops at the first local failure and reports the repository as unrecorded', async () => {
    const entryId = await unstarred();
    failWrites(testDb());

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data).toMatchObject({
      restarred: [],
      unrecorded: [1],
      failed: [],
      notAttempted: [2, 4],
      stoppedBy: { messageKey: 'errors.userData.storage' },
    });
    expect(harness.writes()).toEqual(['PUT example-org/repo-1']);
    expect(await harness.restarIds(entryId)).toEqual([1, 2, 4]);
  });
});

describe('undoUnstar: a cancel never cuts a PUT short (review M1)', () => {
  it('settles a PUT that was on its way when the user cancelled, then stops', async () => {
    const entryId = await unstarred();
    const controller = new AbortController();
    server.use(
      http.put(`${TEST_API}/user/starred/:owner/:repo`, () => {
        controller.abort();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const undone = await undoUnstar(testDb(), entryId, runnerDeps({ signal: controller.signal }));

    expect(undone.success && undone.data).toMatchObject({
      restarred: [1],
      failed: [],
      notAttempted: [2, 4],
      stoppedBy: null,
      cancelled: true,
    });
    expect(await testDb().repos.get(1)).toMatchObject({ sources: { starred: true } });
    expect(await harness.restarIds(entryId)).toEqual([2, 4]);
  });

  it('asks GitHub after a lost answer, and settles a PUT that went through', async () => {
    const entryId = await unstarred();
    starredEndpoint({ 'PUT example-org/repo-1': 'network' });

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data).toMatchObject({ restarred: [1, 2, 4], failed: [] });
    expect(await testDb().undoLog.count()).toBe(0);
  });

  it('reports a PUT that did not go through, keeps it in the entry, and goes on', async () => {
    const entryId = await unstarred();
    starredEndpoint({ 'PUT example-org/repo-1': 'network', 'GET example-org/repo-1': 404 });

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data).toMatchObject({
      restarred: [2, 4],
      failed: [
        {
          repoId: 1,
          fullName: 'example-org/repo-1',
          failure: { messageKey: 'errors.saved.network' },
        },
      ],
      stoppedBy: null,
    });
    expect(await harness.restarIds(entryId)).toEqual([1]);
  });
});

describe('undoUnstar: renamed repositories and refusals (review L2)', () => {
  it('stars the repository under the current name of its row', async () => {
    const entryId = await unstarred();
    const row = (await testDb().repos.get(4)) as Repo;
    await testDb().repos.put({ ...row, fullName: 'example-org/renamed-4' });

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data.restarred).toEqual([1, 2, 4]);
    expect(harness.writes()).toEqual([
      'PUT example-org/repo-1',
      'PUT example-org/repo-2',
      'PUT example-org/renamed-4',
    ]);
  });

  it('reports a repository GitHub no longer finds, and goes on', async () => {
    const entryId = await unstarred();
    starredEndpoint({ 'PUT example-org/repo-2': 404 });

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data).toMatchObject({
      restarred: [1, 4],
      failed: [{ repoId: 2, failure: { params: { status: 404 } } }],
      stoppedBy: null,
    });
  });

  it('reports a repository GitHub cannot reach under its name, and goes on', async () => {
    const entryId = await unstarred();
    starredEndpoint({ 'PUT example-org/repo-1': 'network', 'GET example-org/repo-1': 'network' });

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data).toMatchObject({
      restarred: [2, 4],
      failed: [{ repoId: 1, failure: { messageKey: 'errors.bulk.repoMoved' } }],
      stoppedBy: null,
    });
  });
});

describe('undoUnstar: a star given and taken back on github.com since (review L6)', () => {
  it('leaves a repository a sync saw starred again, though it is unstarred again now', async () => {
    const entryId = await unstarred();
    const row = (await testDb().repos.get(1)) as Repo;
    // A sync saw it starred again (run-9), then a reconcile took the star away: the corpus
    // state is the one the unstar left, only the run that last saw the star moved on.
    await testDb().repos.put({ ...row, seen: { ...row.seen, starredRunId: 'run-9' } });

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data).toMatchObject({ restarred: [2, 4], stale: [1] });
    expect(harness.writes()).toEqual(['PUT example-org/repo-2', 'PUT example-org/repo-4']);
    expect(await testDb().savedRepos.get(1)).toMatchObject({ deletedAt: null });
  });
});

describe('undoUnstar: the settle sweep (review L3)', () => {
  it('turns gone a row the settle leaves with no source and no save', async () => {
    const entryId = await unstarred();
    server.use(
      http.put(`${TEST_API}/user/starred/:owner/:repo`, async ({ params }) => {
        if (params.repo === 'repo-1') {
          const row = (await testDb().repos.get(1)) as Repo;
          await testDb().repos.put({ ...row, starredAt: '2026-11-03T09:00:00.000Z' });
        }
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success && undone.data.restarred).toEqual([1, 2, 4]);
    expect(await testDb().savedRepos.get(1)).toMatchObject({
      deletedAt: expect.any(String) as string,
    });
    expect(await testDb().repos.get(1)).toMatchObject({
      sources: { starred: false, owned: false },
      status: 'gone',
    });
  });
});
