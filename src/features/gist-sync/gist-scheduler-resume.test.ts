// Review round 2 L4: a run that loaded the old token can end after a new token was saved. Its
// refusal dates from when it loaded the token, so the runs of their own go on with the new one;
// and the resume's "Sync now", refused while that run held the lock, runs once it is over.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { connectGistToken, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { fired } from '../../../tests/support/sync-scheduler';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { createSyncLock, type SyncLock } from '@/features/corpus/sync-lock';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { getDb } from '@/shared/db/db';
import { META_FILE } from './gist-payload';
import { ALARM_GIST_HOURLY, createGistScheduler, type GistSchedulerDeps } from './gist-scheduler';
import { INITIAL_GIST_STATE, loadGistState, saveGistState } from './gist-state-store';
import type { GistSyncOutcome } from './gist-sync';

let server: GistServer;

/** A lock that counts the runs it refused, so a test knows when one found it held. */
function countingLock() {
  const lock = createSyncLock({ name: `gist-resume-${crypto.randomUUID()}` });
  let refused = 0;
  const counting: SyncLock = {
    runExclusive: async (task) => {
      const outcome = await lock.runExclusive(task);
      refused += outcome.acquired ? 0 : 1;
      return outcome;
    },
  };
  return { lock: counting, refused: () => refused };
}

function scheduler(overrides: Partial<GistSchedulerDeps> = {}) {
  const made = createGistScheduler({
    alarms: fakeBrowser.alarms,
    lock: countingLock().lock,
    watch: () => () => undefined,
    ...overrides,
  });
  made.register();
  return made;
}

/** A sync whose first run lasts until `release` is called. */
function heldSync() {
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const sync = vi
    .fn<() => Promise<GistSyncOutcome>>()
    .mockImplementationOnce(async () => {
      await held;
      return SYNCED_OUTCOME;
    })
    .mockResolvedValue(SYNCED_OUTCOME);
  return { sync, release };
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** The user saves a new token: the profile's verifiedAt moves to now. */
async function saveNewToken(): Promise<string> {
  const verifiedAt = new Date().toISOString();
  await fakeBrowser.storage.local.set({
    [AUTH_PROFILE_KEY]: { login: 'example-user', verifiedAt },
  });
  return verifiedAt;
}

beforeEach(async () => {
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
  server = setupGistServer();
  await connectGistToken();
  const id = server.seed({ description: GIST_DESCRIPTION, files: { [META_FILE]: '{}' } });
  await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle', gistId: id });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await getDb().gistState.clear();
});

describe('the Gist scheduler around a token save', () => {
  it('dates the old token’s refusal before the save, so the hourly run goes on', async () => {
    const made = scheduler();
    let savedAt = '';
    server.failWith(401);
    server.onRequest('GET /gists/:id', async () => {
      server.onRequest('GET /gists/:id', null);
      await pause(5);
      savedAt = await saveNewToken();
      await pause(5);
    });

    expect((await made.runNow()).status).toBe('failed');
    const { lastError } = await loadGistState(getDb());
    expect(lastError?.code).toBe('token');
    expect(Date.parse(lastError?.at ?? '')).toBeLessThan(Date.parse(savedAt));

    server.failWith(null);
    const read = server.calls('GET /gists/:id');
    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
    await made.idle();

    expect(server.calls('GET /gists/:id')).toBeGreaterThan(read);
  });

  it('runs a Sync now that came while a run held the lock, once, after that run', async () => {
    const { sync, release } = heldSync();
    const made = scheduler({ sync });

    const first = made.runNow();
    await vi.waitFor(() => {
      expect(sync).toHaveBeenCalledTimes(1);
    });
    expect(await made.runNow()).toEqual({ status: 'busy' });
    expect(await made.runNow()).toEqual({ status: 'busy' });
    release();
    await first;
    await made.idle();

    expect(sync).toHaveBeenCalledTimes(2);
  });

  it('queues nothing for a run of its own that found the lock held', async () => {
    const { sync, release } = heldSync();
    const counting = countingLock();
    const made = scheduler({ sync, lock: counting.lock });

    const first = made.runNow();
    await vi.waitFor(() => {
      expect(sync).toHaveBeenCalledTimes(1);
    });
    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_GIST_HOURLY));
    await vi.waitFor(() => {
      expect(counting.refused()).toBe(1);
    });
    release();
    await first;
    await made.idle();

    expect(sync).toHaveBeenCalledTimes(1);
  });
});
