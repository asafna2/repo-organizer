import { describe, expect, it } from 'vitest';
import { planFor } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { setupUnstarHarness } from '../../../tests/support/unstar';
import { applyBulkPlan } from './bulk-apply';
import { undoUnstar } from './unstar-runner';

// T6.07: where an unstar run or its undo stops: a revoked token (401), no permission (403), an
// aborted run; the progress it reports; and an entry that is not an unstar.

const testDb = setupTestDb();
const harness = setupUnstarHarness(testDb);
const { runnerDeps, starredEndpoint, run } = harness;

describe('runUnstar and undoUnstar: stops and progress', () => {
  it('stops at a revoked token (401) and reports the rest as not tried', async () => {
    starredEndpoint({ 'DELETE example-org/repo-2': 401 });

    const report = await run(true);

    expect(report.done).toEqual([1]);
    expect(report.failed.map((item) => item.repoId)).toEqual([2]);
    expect(report.notAttempted).toEqual([4]);
    expect(report.stoppedBy).toEqual({ messageKey: 'errors.github.auth' });
  });

  it('reports progress and stops before the next request once the signal aborts', async () => {
    starredEndpoint();
    const controller = new AbortController();
    let progress: readonly (readonly [number, number])[] = [];

    const report = await run(true, {
      signal: controller.signal,
      onProgress: (completed, total) => {
        progress = [...progress, [completed, total]];
        controller.abort();
      },
    });

    expect(report.done).toEqual([1]);
    expect(report.notAttempted).toEqual([2, 4]);
    expect(report.stoppedBy).toBeNull();
    expect(report.cancelled).toBe(true);
    expect(progress).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it('reports the progress of the undo from its start, with the number to star again', async () => {
    starredEndpoint();
    const report = await run(true);
    let progress: readonly (readonly [number, number])[] = [];

    await undoUnstar(
      testDb(),
      report.entryId ?? '',
      runnerDeps({
        onProgress: (completed, total) => {
          progress = [...progress, [completed, total]];
        },
      }),
    );

    expect(progress).toEqual([
      [0, 3],
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it('stops the undo at a 403 and keeps the rest in the entry', async () => {
    starredEndpoint({ 'PUT example-org/repo-1': 403 });
    const report = await run(true);

    const undone = await undoUnstar(testDb(), report.entryId ?? '', runnerDeps());

    expect(undone.success && undone.data).toEqual({
      restarred: [],
      unrecorded: [],
      cancelled: false,
      failed: [
        {
          repoId: 1,
          fullName: 'example-org/repo-1',
          failure: { messageKey: 'errors.bulk.restarFailed', params: { status: 403 } },
        },
      ],
      stale: [],
      notAttempted: [2, 4],
      stoppedBy: { messageKey: 'errors.bulk.noStarPermission' },
    });
    expect(await harness.restarIds(report.entryId)).toEqual([1, 2, 4]);
  });

  it('leaves an entry that is not an unstar to the undo log', async () => {
    const plan = await planFor(testDb(), { kind: 'save' }, [3]);
    const applied = await applyBulkPlan(testDb(), plan, harness.deps());
    const entryId = applied.success ? (applied.data.entryId ?? '') : '';

    const undone = await undoUnstar(testDb(), entryId, runnerDeps());

    expect(undone.success ? null : undone.error.code).toBe('not-unstar');
  });
});
