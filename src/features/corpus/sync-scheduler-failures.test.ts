import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { restRepoJson, starredItemsJson } from '../../../tests/fixtures/corpus';
import { starredHandler, userReposHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { SYNC_NOW, setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { createTokenStore } from '@/features/auth/token-store';
import { parseToken } from '@/features/auth/token-schema';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import type { SyncLock } from './sync-lock';
import { createSyncLock } from './sync-lock';
import {
  ALARM_RESUME,
  createSyncScheduler,
  storedTokenClient,
  type AlarmsApi,
} from './sync-scheduler';

const testDb = setupTestDb();

function scheduler(lock: SyncLock, alarms: AlarmsApi = fakeBrowser.alarms) {
  const logger = createLogger({ dev: false });
  return {
    logger,
    scheduled: createSyncScheduler({
      db: testDb(),
      alarms,
      getClient: () => Promise.resolve(testClient()),
      lock,
      clock: manualClock(SYNC_NOW),
      logger,
    }),
  };
}

describe('storedTokenClient', () => {
  it('builds no client while no token is stored', async () => {
    expect(await storedTokenClient()).toBeNull();
  });

  it('builds a client for the API base once a token is stored', async () => {
    const token = parseToken('fake_token_for_tests_0002');
    if (!token.success) {
      throw new Error('The test token is invalid.');
    }
    await createTokenStore().saveToken(token.data);

    const client = await storedTokenClient();

    expect(client?.baseUrl).toMatch(/^https?:\/\//);
  });
});

describe('scheduler failures', () => {
  it('answers busy and logs when the sync lock itself fails', async () => {
    const broken: SyncLock = { runExclusive: () => Promise.reject(new Error('storage gone')) };
    const { scheduled, logger } = scheduler(broken);

    expect(await scheduled.start('full')).toEqual({ status: 'busy' });
    expect(logger.entries().at(-1)).toMatchObject({ level: 'error', context: { kind: 'full' } });
  });

  it('settles a started sync with a failed result when the alarms cannot be written', async () => {
    server.use(starredHandler(starredItemsJson(2)), userReposHandler([restRepoJson(900)]));
    const alarms: AlarmsApi = {
      create: () => Promise.reject(new Error('alarms unavailable')),
      get: () => Promise.resolve(undefined),
      clear: () => Promise.resolve(false),
    };
    const lock = createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` });
    const { scheduled } = scheduler(lock, alarms);

    const started = await scheduled.start('full');
    const result = started.status === 'started' ? await started.done : null;

    expect(result).toMatchObject({ status: 'failed', error: { code: 'internal' } });
    expect(scheduled.isRunning()).toBe(false);
  });

  it('logs a failed scheduled task instead of rejecting idle()', async () => {
    const lock = createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` });
    const alarms: AlarmsApi = {
      create: () => Promise.resolve(),
      get: () => Promise.reject(new Error('alarms unavailable')),
      clear: () => Promise.resolve(false),
    };
    const { scheduled, logger } = scheduler(lock, alarms);
    scheduled.register();

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await scheduled.idle();

    expect(logger.entries().at(-1)).toMatchObject({ level: 'error' });
    expect(await fakeBrowser.alarms.get(ALARM_RESUME)).toBeUndefined();
  });
});
