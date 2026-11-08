import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { restRepoJson, starredItemsJson } from '../../../tests/fixtures/corpus';
import {
  TEST_API,
  rateLimitHeaders,
  starredHandler,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  loadStates,
  requestLog,
  seedState,
  setupTestDb,
  starredPageUrl,
} from '../../../tests/support/corpus-sync';
import { answer, testClient } from '../../../tests/support/github-client';
import { initialSyncState } from '@/shared/db/schema';
import type { SyncState } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { createSyncLock } from './sync-lock';
import { createProgressReporter, readSyncProgress, type SyncProgress } from './sync-progress';
import {
  ALARM_FULL,
  ALARM_INCREMENTAL,
  ALARM_RESUME,
  FULL_PERIOD_MINUTES,
  INCREMENTAL_PERIOD_MINUTES,
  STARTUP_FULL_AFTER_MS,
  createSyncScheduler,
  type SchedulerDeps,
} from './sync-scheduler';

const testDb = setupTestDb();
const HOUR_MS = 60 * 60_000;

/** An alarm event as the browser delivers it. */
function fired(name: string) {
  return { name, scheduledTime: SYNC_NOW, persistAcrossSessions: false };
}

function scheduler(overrides: Partial<SchedulerDeps> = {}) {
  let runs = 0;
  const clock = manualClock(SYNC_NOW);
  return createSyncScheduler({
    db: testDb(),
    alarms: fakeBrowser.alarms,
    getClient: () => Promise.resolve(testClient({ clock })),
    lock: createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` }),
    clock,
    logger: createLogger({ dev: false }),
    newRunId: () => {
      runs += 1;
      return `run-${String(runs)}`;
    },
    ...overrides,
  });
}

function serveCorpus(stars = 3) {
  const starred = requestLog();
  const owned = requestLog();
  server.use(
    starredHandler(starredItemsJson(stars), { onRequest: starred.onRequest }),
    userReposHandler([restRepoJson(900)], { onRequest: owned.onRequest }),
  );
  return { starred: starred.pages, owned: owned.pages };
}

async function alarmNames(): Promise<readonly string[]> {
  return (await fakeBrowser.alarms.getAll()).map((alarm) => alarm.name).toSorted();
}

const fullDone = (at: string): SyncState => ({
  ...initialSyncState('starred'),
  lastFullAt: at,
  lastSuccessAt: at,
  highWaterMark: '2026-10-31T00:00:00Z',
});

const unfinished: SyncState = {
  ...initialSyncState('starred'),
  mode: 'full',
  runId: 'run-open',
  nextUrl: starredPageUrl(1),
  checkpointAt: SYNC_NOW_ISO,
};

describe('ensureAlarms', () => {
  it('creates the incremental (6 h) and full (daily) alarms, and no resume alarm when idle', async () => {
    await scheduler().ensureAlarms();

    expect(await alarmNames()).toEqual([ALARM_FULL, ALARM_INCREMENTAL]);
    expect(await fakeBrowser.alarms.get(ALARM_INCREMENTAL)).toMatchObject({
      periodInMinutes: INCREMENTAL_PERIOD_MINUTES,
    });
    expect(await fakeBrowser.alarms.get(ALARM_FULL)).toMatchObject({
      periodInMinutes: FULL_PERIOD_MINUTES,
    });
    expect(INCREMENTAL_PERIOD_MINUTES).toBe(360);
    expect(FULL_PERIOD_MINUTES).toBe(1440);
  });

  it('creates sync:resume every minute while a full run is unfinished', async () => {
    await seedState(testDb(), unfinished);

    await scheduler().ensureAlarms();

    expect(await alarmNames()).toEqual([ALARM_FULL, ALARM_INCREMENTAL, ALARM_RESUME]);
    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toMatchObject({ periodInMinutes: 1 });
  });

  it('clears a leftover sync:resume when no run is unfinished', async () => {
    await fakeBrowser.alarms.create(ALARM_RESUME, { periodInMinutes: 1 });

    await scheduler().ensureAlarms();

    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toBeUndefined();
  });

  it('keeps existing alarms instead of postponing them', async () => {
    await fakeBrowser.alarms.create(ALARM_FULL, { when: 42, periodInMinutes: FULL_PERIOD_MINUTES });

    await scheduler().ensureAlarms();

    expect((await fakeBrowser.alarms.get(ALARM_FULL))?.scheduledTime).toBe(42);
  });
});

describe('register: browser events', () => {
  it('ensures the alarms on onInstalled and on onStartup', async () => {
    const scheduled = scheduler({ getClient: () => Promise.resolve(null) });
    scheduled.register();

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });

    await scheduled.idle();
    expect(await alarmNames()).toEqual([ALARM_FULL, ALARM_INCREMENTAL]);

    await fakeBrowser.alarms.clearAll();
    await fakeBrowser.runtime.onStartup.trigger();
    await scheduled.idle();
    expect(await alarmNames()).toEqual([ALARM_FULL, ALARM_INCREMENTAL]);
  });

  it('runs a full sync at browser start when the last one is 12 hours old', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), fullDone(new Date(SYNC_NOW - STARTUP_FULL_AFTER_MS).toISOString()));
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.runtime.onStartup.trigger();

    await scheduled.idle();

    expect(requests.starred()).toEqual([1]);
    expect(requests.owned()).toEqual([1]);
    expect((await loadStates(testDb())).starred.lastFullAt).toBe(SYNC_NOW_ISO);
  });

  it('does not sync at browser start when the last full sync is recent', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), fullDone(new Date(SYNC_NOW - 2 * HOUR_MS).toISOString()));
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.runtime.onStartup.trigger();

    await scheduled.idle();

    expect(requests.starred()).toEqual([]);
  });

  it('sends no request at all without a stored token', async () => {
    const requests = serveCorpus();
    const getClient = vi.fn(() => Promise.resolve(null));
    const scheduled = scheduler({ getClient });
    scheduled.register();

    await fakeBrowser.runtime.onStartup.trigger();

    await scheduled.idle();
    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_FULL));
    await scheduled.idle();

    expect(getClient).toHaveBeenCalled();
    expect(requests.starred()).toEqual([]);
    expect(await scheduled.start('full')).toEqual({ status: 'no-token' });
  });
});

describe('alarms', () => {
  it('runs an incremental sync on sync:incremental', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), fullDone('2026-11-02T10:00:00Z'));
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_INCREMENTAL));

    await scheduled.idle();

    expect(requests.starred()).toEqual([1]);
    expect(requests.owned()).toEqual([]);
  });

  it('runs a full sync on sync:full and clears sync:resume when it completes', async () => {
    const requests = serveCorpus(150);
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_FULL));

    await scheduled.idle();

    expect(requests.starred()).toEqual([1, 2]);
    expect(requests.owned()).toEqual([1]);
    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toBeUndefined();
  });

  it('resumes an unfinished run on sync:resume', async () => {
    const requests = serveCorpus(150);
    await seedState(testDb(), { ...unfinished, nextUrl: starredPageUrl(2) });
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_RESUME));

    await scheduled.idle();

    expect(requests.starred()).toEqual([2]);
    expect((await loadStates(testDb())).starred.runId).toBeNull();
  });

  it('clears sync:resume and sends nothing when no run is unfinished', async () => {
    const requests = serveCorpus();
    await fakeBrowser.alarms.create(ALARM_RESUME, { periodInMinutes: 1 });
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_RESUME));

    await scheduled.idle();

    expect(requests.starred()).toEqual([]);
    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toBeUndefined();
  });

  it('schedules sync:resume for the rate limit reset when a full run is rate limited', async () => {
    const resetSeconds = Math.floor(SYNC_NOW / 1000) + 900;
    server.use(
      http.get(`${TEST_API}/user/starred`, () =>
        answer(403, { message: 'API rate limit exceeded' }, rateLimitHeaders(0, resetSeconds)),
      ),
    );
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_FULL));

    await scheduled.idle();

    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toMatchObject({
      scheduledTime: resetSeconds * 1000,
      periodInMinutes: 1,
    });
  });

  it('skips scheduled syncs after a 401 until a manual sync, and keeps the data', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), {
      ...fullDone('2026-11-02T10:00:00Z'),
      phase: 'error',
      lastError: { code: 'auth', message: 'errors.github.auth', at: SYNC_NOW_ISO },
    });
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_INCREMENTAL));

    await scheduled.idle();
    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_FULL));
    await scheduled.idle();
    expect(requests.starred()).toEqual([]);

    const manual = await scheduled.start('incremental');
    expect(manual.status).toBe('started');
    await (manual.status === 'started' ? manual.done : null);
    expect(requests.starred()).toEqual([1]);
  });

  it('ignores alarms it does not own', async () => {
    const requests = serveCorpus();
    const scheduled = scheduler();
    scheduled.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired('followups:check'));

    await scheduled.idle();

    expect(requests.starred()).toEqual([]);
  });
});

describe('start, cancel and status', () => {
  it('answers busy while a sync runs, and cancels it at the next page', async () => {
    serveCorpus(300);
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
    const scheduled = scheduler();

    const first = await scheduled.start('full');
    expect(first.status).toBe('started');
    expect(scheduled.isRunning()).toBe(true);
    expect((await scheduled.status()).running).toBe(true);
    expect(await scheduled.start('full')).toEqual({ status: 'busy' });
    expect(await scheduled.cancel()).toBe(true);
    release();

    const result = first.status === 'started' ? await first.done : null;
    expect(result?.status).toBe('cancelled');
    expect(scheduled.isRunning()).toBe(false);
    expect(await scheduled.cancel()).toBe(false);
  });

  it('reports the stored state of each source and whether a sync runs', async () => {
    await seedState(testDb(), fullDone('2026-11-02T10:00:00Z'));

    const status = await scheduler().status();

    expect(status).toEqual({
      running: false,
      starred: fullDone('2026-11-02T10:00:00Z'),
      owned: initialSyncState('owned'),
    });
  });

  it('publishes progress in sync.progress while it runs and when it ends', async () => {
    serveCorpus(150);
    const published = createProgressReporter();
    const report = vi.fn<(progress: SyncProgress) => Promise<void>>(published.report);
    const scheduled = scheduler({ progress: { ...published, report } });

    const started = await scheduled.start('full');
    await (started.status === 'started' ? started.done : null);

    const steps = report.mock.calls.map(([progress]) => [
      progress.phase,
      progress.source,
      progress.pages,
      progress.items,
    ]);
    expect(steps).toEqual([
      ['running', null, 0, 0],
      ['running', 'starred', 1, 100],
      ['running', 'starred', 2, 150],
      ['running', 'owned', 1, 1],
      ['idle', 'owned', 1, 1],
    ]);
    expect(await readSyncProgress()).toMatchObject({
      phase: 'idle',
      kind: 'full',
      error: null,
      startedAt: SYNC_NOW_ISO,
    });
  });

  it('publishes the error key and the retry time of a failed sync', async () => {
    server.use(http.get(`${TEST_API}/user/starred`, () => answer(500)));
    const scheduled = scheduler();

    const started = await scheduled.start('full');
    await (started.status === 'started' ? started.done : null);

    expect(await readSyncProgress()).toMatchObject({
      phase: 'error',
      error: 'errors.github.http',
      retryAt: new Date(SYNC_NOW + 60_000).toISOString(),
    });
  });
});
