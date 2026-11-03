import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  loadStates,
  seedState,
  setupTestDb,
  starredPageUrl,
} from '../../../tests/support/corpus-sync';
import { fired, serveCorpus, testScheduler } from '../../../tests/support/sync-scheduler';
import { initialSyncState } from '@/shared/db/schema';
import type { SyncState } from '@/shared/db/types';
import { createProgressReporter, readSyncProgress } from './sync-progress';
import { createSyncLock } from './sync-lock';
import { ALARM_FULL, ALARM_INCREMENTAL, ALARM_RESUME } from './sync-scheduler';

// How the scheduler recovers from a 401, a cancel without a request in flight, and a stopped
// worker (review M2, M6).
const testDb = setupTestDb();

const AUTH_ERROR = { code: 'auth', message: 'errors.github.auth', at: SYNC_NOW_ISO } as const;

/** A full run of the stars that stopped on page 2 and keeps its checkpoint. */
const openRun: SyncState = {
  ...initialSyncState('starred'),
  phase: 'error',
  mode: 'full',
  runId: 'run-open',
  nextUrl: starredPageUrl(2),
  checkpointAt: SYNC_NOW_ISO,
  lastFullAt: '2026-11-02T12:00:00Z',
  highWaterMark: '2026-10-31T00:00:00Z',
};

describe('after a 401', () => {
  it('runs scheduled syncs again once a manual sync with a new token was cancelled', async () => {
    const requests = serveCorpus(150);
    await seedState(testDb(), { ...openRun, lastError: AUTH_ERROR });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`${TEST_API}/user/starred`, async () => {
        await gate;
        return undefined;
      }),
    );
    const scheduled = testScheduler(testDb());
    scheduled.register();

    const manual = await scheduled.start('full');
    expect(await scheduled.cancel()).toBe(true);
    release();
    await (manual.status === 'started' ? manual.done : null);
    const before = requests.starred().length;
    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_INCREMENTAL));
    await scheduled.idle();

    expect(requests.starred().length).toBeGreaterThan(before);
  });

  it('resumes a run that a stopped worker left running', async () => {
    const requests = serveCorpus(150);
    await seedState(testDb(), { ...openRun, phase: 'running', lastError: AUTH_ERROR });
    const scheduled = testScheduler(testDb());
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_RESUME));
    await scheduled.idle();

    expect(requests.starred()).toEqual([2]);
  });

  it('clears sync:resume when it finds the run blocked, so the worker stops waking up', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), { ...openRun, lastError: AUTH_ERROR });
    await fakeBrowser.alarms.create(ALARM_RESUME, { periodInMinutes: 1 });
    const scheduled = testScheduler(testDb());
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_RESUME));
    await scheduled.idle();

    expect(requests.starred()).toEqual([]);
    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toBeUndefined();
  });
});

describe('what a stopped worker left running (review L2)', () => {
  const leftover: SyncState = {
    ...initialSyncState('starred'),
    phase: 'running',
    mode: 'incremental',
    runId: 'run-killed',
    lastFullAt: SYNC_NOW_ISO,
  };

  async function reportRunning(): Promise<void> {
    await createProgressReporter().report({
      ...{ phase: 'running', kind: 'incremental', source: 'starred', pages: 1, items: 10 },
      ...{ startedAt: SYNC_NOW_ISO, updatedAt: SYNC_NOW_ISO, error: null, retryAt: null },
    });
  }

  it('shows it idle once the resume alarm finds nothing to resume', async () => {
    await seedState(testDb(), leftover);
    await reportRunning();
    const scheduled = testScheduler(testDb());
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_RESUME));
    await scheduled.idle();

    expect((await loadStates(testDb())).starred).toMatchObject({ phase: 'idle', runId: null });
    expect(await readSyncProgress()).toMatchObject({ phase: 'idle' });
  });

  it('shows it idle at browser start, and keeps the checkpoint of a full run', async () => {
    await seedState(testDb(), { ...openRun, phase: 'running' });
    await reportRunning();
    const scheduled = testScheduler(testDb(), { getClient: () => Promise.resolve(null) });
    scheduled.register();

    await fakeBrowser.runtime.onStartup.trigger();
    await scheduled.idle();

    expect((await loadStates(testDb())).starred).toMatchObject({
      phase: 'idle',
      runId: 'run-open',
      nextUrl: starredPageUrl(2),
    });
    expect(await readSyncProgress()).toMatchObject({ phase: 'idle' });
  });
});

describe('a scheduled full sync that finds the lock taken (review M3)', () => {
  const RETRY_ALARM = 'sync:full-retry';

  it('tries again a few minutes later instead of being dropped', async () => {
    const lock = createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` });
    let release: () => void = () => undefined;
    const holding = lock.runExclusive(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const scheduled = testScheduler(testDb(), { lock });
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_FULL));
    await scheduled.idle();

    expect(await fakeBrowser.alarms.get(RETRY_ALARM)).toMatchObject({
      scheduledTime: SYNC_NOW + 5 * 60_000,
    });

    release();
    await holding;
    const requests = serveCorpus();
    await fakeBrowser.alarms.onAlarm.trigger(fired(RETRY_ALARM));
    await scheduled.idle();

    expect(requests.owned()).toEqual([1]);
    expect((await loadStates(testDb())).starred.lastFullAt).toBe(SYNC_NOW_ISO);
  });

  it('skips the retry when a full sync completed in the meantime', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), { ...initialSyncState('starred'), lastFullAt: SYNC_NOW_ISO });
    const scheduled = testScheduler(testDb());
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(RETRY_ALARM));
    await scheduled.idle();

    expect(requests.starred()).toEqual([]);
  });
});

describe('cancel without a request in flight', () => {
  it('abandons a run that waits for a rate limit reset, with its resume alarm', async () => {
    await seedState(testDb(), {
      ...openRun,
      lastError: { code: 'rate-limit', message: 'errors.github.rateLimit', at: SYNC_NOW_ISO },
    });
    await fakeBrowser.alarms.create(ALARM_RESUME, { when: SYNC_NOW + 900_000 });
    await createProgressReporter().report({
      ...{ phase: 'error', kind: 'full', source: 'starred', pages: 1, items: 100 },
      ...{ startedAt: SYNC_NOW_ISO, updatedAt: SYNC_NOW_ISO },
      ...{ error: 'errors.github.rateLimit', retryAt: new Date(SYNC_NOW + 900_000).toISOString() },
    });
    const scheduled = testScheduler(testDb());

    expect(await scheduled.cancel()).toBe(true);

    expect((await loadStates(testDb())).starred).toMatchObject({
      phase: 'idle',
      runId: null,
      nextUrl: null,
    });
    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toBeUndefined();
    expect(await readSyncProgress()).toMatchObject({ phase: 'idle', retryAt: null, error: null });
  });

  it('answers false when there is nothing to cancel', async () => {
    expect(await testScheduler(testDb()).cancel()).toBe(false);
  });
});
