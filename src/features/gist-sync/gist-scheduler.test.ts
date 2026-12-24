// T8.07 (PRD 3.7): Gist sync runs 30 seconds after the last local change (a one-shot alarm that
// every change moves on), every hour, and when the browser starts. Only while the user has it
// on: off means no alarm and no request. One run at a time; the debounce skips a run when no
// edit was made since the last sync (its own writes do not count).
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { describe, expect, it, vi } from 'vitest';
import { createSyncLock } from '@/features/corpus/sync-lock';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { alarmNames, fired } from '../../../tests/support/sync-scheduler';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { T0, at } from '../../../tests/support/sync-data';
import {
  ALARM_GIST_DEBOUNCE,
  ALARM_GIST_HOURLY,
  GIST_DEBOUNCE_MS,
  GIST_HOURLY_MINUTES,
  createGistScheduler,
  type GistSchedulerDeps,
} from './gist-scheduler';
import { INITIAL_GIST_STATE, saveGistState } from './gist-state-store';
import type { GistSyncOutcome } from './gist-sync';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { SYNCED_ONCE_KEY } from './synced-once';

const testDb = setupTestDb();

const SYNCED: GistSyncOutcome = {
  status: 'synced',
  pushed: true,
  written: 0,
  conflicts: 0,
  repairs: 0,
  attempts: 1,
};

function scheduler(overrides: Partial<GistSchedulerDeps> = {}) {
  const sync = vi.fn(() => Promise.resolve(SYNCED));
  let onChange: () => void = () => undefined;
  const clock = manualClock(T0);
  const made = createGistScheduler({
    db: testDb(),
    alarms: fakeBrowser.alarms,
    lock: createSyncLock({ name: `gist-test-${crypto.randomUUID()}` }),
    sync,
    watch: (callback) => {
      onChange = callback;
      return () => undefined;
    },
    clock,
    logger: createLogger({ dev: false }),
    ...overrides,
  });
  return { made, sync, clock, change: () => onChange() };
}

async function turnOn(syncedStamp: string | null = null) {
  await saveGistState(testDb(), {
    ...INITIAL_GIST_STATE,
    enabled: true,
    phase: 'idle',
    gistId: 'abc123',
    syncedStamp,
  });
}

describe('the Gist scheduler', () => {
  it('keeps an hourly alarm while sync is on, and none while it is off', async () => {
    const { made } = scheduler();

    await made.ensureAlarms();
    expect(await alarmNames()).toEqual([]);
    await turnOn();
    await made.ensureAlarms();

    expect(await alarmNames()).toEqual([ALARM_GIST_HOURLY]);
    expect((await fakeBrowser.alarms.get(ALARM_GIST_HOURLY))?.periodInMinutes).toBe(
      GIST_HOURLY_MINUTES,
    );
  });

  it('moves the debounce alarm to 30 seconds after every local change', async () => {
    await turnOn();
    const { made, clock, change } = scheduler();
    made.register();

    change();
    clock.advance(10_000);
    change();
    await made.idle();

    const alarm = await fakeBrowser.alarms.get(ALARM_GIST_DEBOUNCE);
    expect(alarm?.scheduledTime).toBe(clock.now() + GIST_DEBOUNCE_MS);
  });

  it('sets no alarm for a change while sync is off', async () => {
    const { made, change } = scheduler();
    made.register();

    change();
    await made.idle();

    expect(await alarmNames()).toEqual([]);
  });

  it('runs on the debounce alarm only when an edit was made since the last sync', async () => {
    await turnOn(at(1));
    const { made, sync } = scheduler();
    made.register();
    await testDb().meta.put({ key: 'lastStamp', value: at(1) });

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_DEBOUNCE));
    await made.idle();
    expect(sync).not.toHaveBeenCalled();

    await testDb().meta.put({ key: 'lastStamp', value: at(2) });
    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_DEBOUNCE));
    await made.idle();
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('arms the debounce again when its run finds another run under way (N16, M3)', async () => {
    await turnOn(at(1));
    let release: () => void = () => undefined;
    const slow = vi.fn(
      () =>
        new Promise<GistSyncOutcome>((resolve) => {
          release = () => resolve(SYNCED);
        }),
    );
    const { made } = scheduler({ sync: slow });
    made.register();
    await testDb().meta.put({ key: 'lastStamp', value: at(2) });
    const first = made.runNow();
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    await fakeBrowser.alarms.clear(ALARM_GIST_DEBOUNCE);

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_DEBOUNCE));
    await vi.waitFor(async () => expect(await alarmNames()).toContain(ALARM_GIST_DEBOUNCE));
    release();
    await first;
    await made.idle();

    expect(slow).toHaveBeenCalledTimes(1);
  });

  it('runs on the hourly alarm and when the browser starts', async () => {
    await turnOn();
    const { made, sync } = scheduler();
    made.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
    await fakeBrowser.runtime.onStartup.trigger();
    await made.idle();

    expect(sync).toHaveBeenCalledTimes(2);
    expect(await alarmNames()).toContain(ALARM_GIST_HOURLY);
  });

  // Review F3: a token GitHub refused is not sent again by the alarms, the browser start or an
  // edit; a token saved since the refusal (any token save sets verifiedAt) lets them run again.
  // "Sync now" always runs.
  describe('after GitHub refused the token', () => {
    async function refused(verifiedAt: string | null): Promise<void> {
      await saveGistState(testDb(), {
        ...INITIAL_GIST_STATE,
        enabled: true,
        phase: 'idle',
        gistId: 'abc123',
        syncedStamp: at(0),
        lastError: { code: 'token', messageKey: 'errors.gist.tokenRefused', at: at(5) },
      });
      await testDb().meta.put({ key: 'lastStamp', value: at(6) });
      if (verifiedAt !== null) {
        await fakeBrowser.storage.local.set({
          [AUTH_PROFILE_KEY]: { login: 'example-user', verifiedAt },
        });
      }
    }

    async function fireAll(made: ReturnType<typeof scheduler>['made']): Promise<void> {
      await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
      await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_DEBOUNCE));
      await fakeBrowser.runtime.onStartup.trigger();
      await made.idle();
    }

    it.each([
      ['the token it refused', at(1)],
      ['no stored profile', null],
    ])('waits on its own with %s, while Sync now still runs', async (_case, verifiedAt) => {
      await refused(verifiedAt);
      const { made, sync } = scheduler();
      made.register();

      await fireAll(made);
      expect(sync).not.toHaveBeenCalled();

      expect(await made.runNow()).toEqual(SYNCED);
      expect(sync).toHaveBeenCalledTimes(1);
    });

    it('runs on its own again once a token was saved after the refusal', async () => {
      await refused(at(7));
      const { made, sync } = scheduler();
      made.register();

      await fireAll(made);

      expect(sync).toHaveBeenCalledTimes(3);
    });

    it('runs on its own after any other failure', async () => {
      await saveGistState(testDb(), {
        ...INITIAL_GIST_STATE,
        enabled: true,
        phase: 'idle',
        gistId: 'abc123',
        lastError: { code: 'network', messageKey: 'errors.github.network', at: at(5) },
      });
      const { made, sync } = scheduler();
      made.register();

      await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
      await made.idle();

      expect(sync).toHaveBeenCalledTimes(1);
    });
  });

  it('never runs while sync is off', async () => {
    const { made, sync } = scheduler();
    made.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
    await fakeBrowser.runtime.onStartup.trigger();
    await made.idle();

    expect(sync).not.toHaveBeenCalled();
    expect(await made.runNow()).toEqual({ status: 'off' });
  });

  it('runs one sync at a time', async () => {
    await turnOn();
    let release: () => void = () => undefined;
    const slow = vi.fn(
      () =>
        new Promise<GistSyncOutcome>((resolve) => {
          release = () => resolve(SYNCED);
        }),
    );
    const { made } = scheduler({ sync: slow });

    const first = made.runNow();
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    const second = await made.runNow();
    release();

    expect(second).toEqual({ status: 'busy' });
    expect(await first).toEqual(SYNCED);
  });

  it('clears its alarms after a run that turned the sync off', async () => {
    await turnOn();
    const off: GistSyncOutcome = {
      status: 'failed',
      error: { code: 'permission', messageKey: 'errors.gist.permission', at: at(0) },
      disabled: true,
    };
    const { made } = scheduler({
      sync: async () => {
        await saveGistState(testDb(), INITIAL_GIST_STATE);
        return off;
      },
    });
    await made.ensureAlarms();

    expect(await made.runNow()).toEqual(off);
    expect(await alarmNames()).toEqual([]);
  });

  it('enables through the live check, then keeps the hourly alarm; disabling clears it', async () => {
    const enable = vi.fn(async () => {
      await turnOn();
      return SYNCED;
    });
    const { made } = scheduler({ enable });

    expect(await made.enable()).toEqual(SYNCED);
    expect(await alarmNames()).toEqual([ALARM_GIST_HOURLY]);
    await made.disable();

    expect(await alarmNames()).toEqual([]);
    expect(await made.runNow()).toEqual({ status: 'off' });
  });
});

describe('the synced-once marker (D62)', () => {
  const failed: GistSyncOutcome = {
    status: 'failed',
    error: { code: 'token', messageKey: 'errors.gist.tokenRefused', at: at(0) },
    disabled: false,
  };
  const marker = async () =>
    (await fakeBrowser.storage.local.get(SYNCED_ONCE_KEY))[SYNCED_ONCE_KEY];

  // Review F5a: it names the profile's login at the time of the synced outcome.
  it('is set after a run or an enable that synced, and not after a failure', async () => {
    await turnOn();
    await fakeBrowser.storage.local.set({ [AUTH_PROFILE_KEY]: { login: 'example-user' } });
    const failing = scheduler({ sync: () => Promise.resolve(failed) });
    await failing.made.runNow();
    expect(await marker()).toBeUndefined();

    await scheduler().made.runNow();
    expect(await marker()).toEqual({ login: 'example-user' });

    await fakeBrowser.storage.local.remove(SYNCED_ONCE_KEY);
    await scheduler({ enable: () => Promise.resolve(SYNCED) }).made.enable();
    expect(await marker()).toEqual({ login: 'example-user' });
  });

  // Review F1: the restore of the backup gist goes through the same lock and sets the marker.
  it('restores under the lock, sets the marker when it synced, and passes a refusal on', async () => {
    await fakeBrowser.storage.local.set({ [AUTH_PROFILE_KEY]: { login: 'example-user' } });
    const refusal = { status: 'refused', reason: 'not-empty' } as const;

    expect(await scheduler({ restore: () => Promise.resolve(refusal) }).made.restore()).toEqual(
      refusal,
    );
    expect(await marker()).toBeUndefined();
    expect(await scheduler({ restore: () => Promise.resolve(SYNCED) }).made.restore()).toEqual(
      SYNCED,
    );
    expect(await marker()).toEqual({ login: 'example-user' });
    expect(await alarmNames()).toEqual([]);
  });

  it('answers busy to a restore while a run holds the lock', async () => {
    await turnOn();
    let release: () => void = () => undefined;
    const slow = vi.fn(
      () =>
        new Promise<GistSyncOutcome>((resolve) => {
          release = () => resolve(SYNCED);
        }),
    );
    const restore = vi.fn(() => Promise.resolve(SYNCED));
    const { made } = scheduler({ sync: slow, restore });

    const first = made.runNow();
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    const second = await made.restore();
    release();

    expect(second).toEqual({ status: 'busy' });
    expect(restore).not.toHaveBeenCalled();
    expect(await first).toEqual(SYNCED);
  });

  it('keeps the outcome of a run when storage refuses the marker', async () => {
    await turnOn();
    const refuse = () => Promise.reject(new Error('quota'));
    const broken = { get: refuse, set: refuse, remove: refuse };

    expect(await scheduler({ storage: broken }).made.runNow()).toEqual(SYNCED);
  });
});
