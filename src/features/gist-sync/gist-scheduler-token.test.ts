// D62, review F3: a token GitHub refused is not sent again by the alarms, the browser start or an
// edit; a token saved since the refusal (any token save sets the profile's verifiedAt) lets them
// run again. "Sync now" always runs. Review round 2: a save at the very time of the refusal does
// not count as a new token, and a profile that cannot be read leaves the runs waiting. Review round
// 2 L6: neither does a save at a time still to come (the clock ran ahead when the token was saved).
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { createSyncLock } from '@/features/corpus/sync-lock';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { T0, at } from '../../../tests/support/sync-data';
import { fired } from '../../../tests/support/sync-scheduler';
import {
  ALARM_GIST_DEBOUNCE,
  ALARM_GIST_HOURLY,
  createGistScheduler,
  type GistSchedulerDeps,
} from './gist-scheduler';
import { INITIAL_GIST_STATE, saveGistState } from './gist-state-store';
import type { GistSyncOutcome } from './gist-sync';

const testDb = setupTestDb();

const SYNCED: GistSyncOutcome = {
  status: 'synced',
  pushed: true,
  written: 0,
  conflicts: 0,
  repairs: 0,
  attempts: 1,
};

/** The refusal, at(5); the clock reads at(10). */
const REFUSED_AT = at(5);

function scheduler(overrides: Partial<GistSchedulerDeps> = {}) {
  const sync = vi.fn(() => Promise.resolve(SYNCED));
  const made = createGistScheduler({
    db: testDb(),
    alarms: fakeBrowser.alarms,
    lock: createSyncLock({ name: `gist-test-${crypto.randomUUID()}` }),
    sync,
    watch: () => () => undefined,
    clock: manualClock(T0 + 10 * 60_000),
    logger: createLogger({ dev: false }),
    ...overrides,
  });
  return { made, sync };
}

/** The sync on, GitHub's refusal of the token as its last error, and an edit to send. */
async function refused(profile: unknown): Promise<void> {
  await saveGistState(testDb(), {
    ...INITIAL_GIST_STATE,
    enabled: true,
    phase: 'idle',
    gistId: 'abc123',
    syncedStamp: at(0),
    lastError: { code: 'token', messageKey: 'errors.gist.tokenRefused', at: REFUSED_AT },
  });
  await testDb().meta.put({ key: 'lastStamp', value: at(6) });
  if (profile !== undefined) {
    await fakeBrowser.storage.local.set({ [AUTH_PROFILE_KEY]: profile });
  }
}

function profileSavedAt(verifiedAt: string) {
  return { login: 'example-user', verifiedAt };
}

async function fireAll(made: ReturnType<typeof scheduler>['made']): Promise<void> {
  await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
  await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_DEBOUNCE));
  await fakeBrowser.runtime.onStartup.trigger();
  await made.idle();
}

describe('the Gist scheduler after GitHub refused the token', () => {
  it.each([
    ['the token it refused', profileSavedAt(at(1))],
    ['a token saved at the very time of the refusal', profileSavedAt(REFUSED_AT)],
    ['a token saved at a time still to come', profileSavedAt(at(20))],
    ['no stored profile', undefined],
    ['a profile that is not one', 'example-user'],
    ['a profile whose save time is not a time', profileSavedAt('yesterday')],
  ])('waits on its own with %s, while Sync now still runs', async (_case, profile) => {
    await refused(profile);
    const { made, sync } = scheduler();
    made.register();

    await fireAll(made);
    expect(sync).not.toHaveBeenCalled();

    expect(await made.runNow()).toEqual(SYNCED);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('waits on its own when storage cannot be read', async () => {
    await refused(profileSavedAt(at(7)));
    const storage = {
      get: () => Promise.reject(new Error('storage is gone')),
      set: () => Promise.resolve(),
      remove: () => Promise.resolve(),
    };
    const { made, sync } = scheduler({ storage });
    made.register();

    await fireAll(made);

    expect(sync).not.toHaveBeenCalled();
  });

  it('runs on its own again once a token was saved after the refusal', async () => {
    await refused(profileSavedAt(at(7)));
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
      lastError: { code: 'network', messageKey: 'errors.github.network', at: REFUSED_AT },
    });
    const { made, sync } = scheduler();
    made.register();

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
    await made.idle();

    expect(sync).toHaveBeenCalledTimes(1);
  });
});
