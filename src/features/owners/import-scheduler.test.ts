// T7.23 (FR-19, PRD 3.4, 3.8, R28): the owner import keeps going after the service worker was
// stopped. While a batch of this device waits for stars, or an undo is under way, the
// `import:resume` alarm wakes the worker every minute, or at the bucket's next slot; a worker
// started afresh (a simulated kill) finds the work in IndexedDB and storage.local and finishes
// it. One run at a time: a run started while another holds the lock leaves the work to it.
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { WRITE_THROTTLE_KEY } from '@/features/github-api/write-throttle';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import {
  listedOf,
  quiet,
  serveOwner,
  setupImportHarness,
} from '../../../tests/support/owner-import';
import type { LockLease } from '@/features/corpus/sync-lock';
import { createImportBatchStore } from './import-batch-store';
import type { ImportChoice } from './import-plan';
import {
  ALARM_IMPORT_RESUME,
  IMPORT_RESUME_PERIOD_MINUTES,
  createImportScheduler,
  type ImportSchedulerDeps,
} from './import-scheduler';
import { startUndo } from './undo-import';

const testDb = setupTestDb();
const harness = setupImportHarness(testDb);

/** A worker's scheduler: a fresh one stands for a worker started again after a kill. */
function worker(overrides: Partial<ImportSchedulerDeps> = {}) {
  return createImportScheduler({
    db: testDb(),
    storeDeps: harness.deps(),
    alarms: fakeBrowser.alarms,
    client: () => Promise.resolve(testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } })),
    canWriteStars: () => Promise.resolve(true),
    throttle: harness.throttle(),
    storage: fakeBrowser.storage.local,
    clock: harness.deps().clock,
    logger: quiet,
    ...overrides,
  });
}

function stars(...ids: readonly number[]): readonly ImportChoice[] {
  return ids.map((id) => ({ id, action: 'star', target: { kind: 'none' } }));
}

async function statuses(batchId: string): Promise<readonly string[]> {
  const batch = await createImportBatchStore(testDb(), harness.deps()).get(batchId);
  return (batch?.items ?? []).map((item) => item.status);
}

/** The hourly budget used up by 449 writes from `start` on, one a second. */
async function nearlyFullHour(start: number): Promise<void> {
  const grants = Array.from({ length: 449 }, (_, index) => start + index * 1000);
  await fakeBrowser.storage.local.set({
    [WRITE_THROTTLE_KEY]: { v: 1, grants, pausedUntil: null, strikes: 0 },
  });
}

describe('the import scheduler', () => {
  it('goes on after a kill: the alarm wakes a fresh worker that writes the rest', async () => {
    harness.starEndpoint();
    const now = harness.deps().clock.now();
    await nearlyFullHour(now - 448_000 - 1000);
    const batch = await harness.confirm(stars(1, 2, 3));

    const first = worker();
    expect(await first.runPending(listedOf(1, 2, 3))).toEqual({
      status: 'waiting',
      retryAt: now - 449_000 + 3_600_000,
    });
    expect(await statuses(batch.id)).toEqual(['done', 'pending', 'pending']);
    expect(await fakeBrowser.alarms.get(ALARM_IMPORT_RESUME)).toMatchObject({
      scheduledTime: now - 449_000 + 3_600_000,
      periodInMinutes: IMPORT_RESUME_PERIOD_MINUTES,
    });

    serveOwner('example-org', 'Organization', 3);
    harness.deps().clock.set(now - 449_000 + 3_600_000);
    const fresh = worker();
    fresh.register();
    await fakeBrowser.alarms.onAlarm.trigger({
      name: ALARM_IMPORT_RESUME,
      scheduledTime: harness.deps().clock.now(),
      persistAcrossSessions: false,
    });
    await fresh.idle();

    expect(await statuses(batch.id)).toEqual(['done', 'done', 'done']);
    expect(harness.requests().map((request) => request.name)).toEqual([
      'example-org/repo-1',
      'example-org/repo-2',
      'example-org/repo-3',
    ]);
    expect(await fakeBrowser.alarms.get(ALARM_IMPORT_RESUME)).toBeUndefined();
  });

  it('keeps the alarm while work waits and clears it when none is left, also at startup', async () => {
    harness.starEndpoint();
    const batch = await harness.confirm(stars(1));
    const scheduler = worker();
    scheduler.register();

    await fakeBrowser.runtime.onStartup.trigger();
    await scheduler.idle();
    expect(await fakeBrowser.alarms.get(ALARM_IMPORT_RESUME)).toMatchObject({
      periodInMinutes: IMPORT_RESUME_PERIOD_MINUTES,
    });

    expect(await scheduler.runPending(listedOf(1))).toEqual({ status: 'done' });
    expect(await statuses(batch.id)).toEqual(['done']);
    expect(await fakeBrowser.alarms.get(ALARM_IMPORT_RESUME)).toBeUndefined();

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await scheduler.idle();
    expect(await fakeBrowser.alarms.get(ALARM_IMPORT_RESUME)).toBeUndefined();
  });

  it('finishes an undo that a kill interrupted', async () => {
    harness.starEndpoint();
    const batch = await harness.confirm(stars(1, 2));
    await worker().runPending(listedOf(1, 2));
    const undoDeps = worker().undoDeps;
    const started = await startUndo(undoDeps, batch.id);
    expect(started.success).toBe(true);

    const fresh = worker();
    expect(await fresh.runPending()).toEqual({ status: 'done' });

    expect(harness.requests().map((request) => request.method)).toEqual([
      'PUT',
      'PUT',
      'DELETE',
      'DELETE',
    ]);
    expect(
      (await createImportBatchStore(testDb(), harness.deps()).get(batch.id))?.undoneAt,
    ).not.toBeNull();
  });

  it('leaves the work to the run that holds the lock', async () => {
    harness.starEndpoint();
    await harness.confirm(stars(1));
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const lease: LockLease = { renew: () => Promise.resolve() };
    const lock = {
      runExclusive: async <T>(task: (current: LockLease) => Promise<T>) => {
        await held;
        return { acquired: true as const, value: await task(lease) };
      },
    };
    const busyLock = { runExclusive: () => Promise.resolve({ acquired: false as const }) };

    expect(await worker({ lock: busyLock }).runPending()).toEqual({ status: 'busy' });
    const running = worker({ lock }).runPending(listedOf(1));
    release();
    expect(await running).toEqual({ status: 'done' });
  });

  it('kicks a run in the background and tells when it is idle', async () => {
    harness.starEndpoint();
    const batch = await harness.confirm(stars(1));
    const scheduler = worker();

    scheduler.kick(listedOf(1));
    await scheduler.idle();

    expect(await statuses(batch.id)).toEqual(['done']);
  });
});
