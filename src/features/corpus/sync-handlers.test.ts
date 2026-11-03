import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { restRepoJson, starredItemsJson, storedRepo } from '../../../tests/fixtures/corpus';
import { http } from 'msw';
import {
  TEST_API,
  starredHandler,
  userReposHandler,
} from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { SYNC_NOW, setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { initialSyncState } from '@/shared/db/schema';
import { createLogger } from '@/shared/logger';
import type { SenderInfo } from '@/shared/messaging/protocol';
import { createMessageRouter } from '@/shared/messaging/router';
import { manualClock } from '@/shared/time/clock';
import { createRepoStore } from './repo-store';
import { createSyncHandlers } from './sync-handlers';
import { createSyncLock } from './sync-lock';
import { createSyncScheduler, type SchedulerDeps } from './sync-scheduler';

const testDb = setupTestDb();
const DASHBOARD: SenderInfo = {
  id: fakeBrowser.runtime.id,
  url: fakeBrowser.runtime.getURL('/dashboard.html'),
};

function router(overrides: Partial<SchedulerDeps> = {}) {
  const logger = createLogger({ dev: false });
  const clock = manualClock(SYNC_NOW);
  const scheduler = createSyncScheduler({
    db: testDb(),
    alarms: fakeBrowser.alarms,
    getClient: () => Promise.resolve(testClient({ clock })),
    lock: createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` }),
    clock,
    logger,
    ...overrides,
  });
  const handlers = createSyncHandlers({ scheduler, repos: createRepoStore(testDb(), logger) });
  return { scheduler, router: createMessageRouter({ handlers, logger }) };
}

describe('sync/start', () => {
  it('accepts the request at once and runs the sync in the background', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(starredHandler(starredItemsJson(5)), userReposHandler([restRepoJson(900)]));
    server.use(
      http.get(`${TEST_API}/user/starred`, async () => {
        await gate;
        return undefined;
      }),
    );
    const { router: messages, scheduler } = router();

    const response = await messages.handle(
      { type: 'sync/start', payload: { mode: 'full' } },
      DASHBOARD,
    );

    // The answer came while the first page was still held back.
    expect(response).toEqual({ success: true, data: { accepted: true } });
    expect(scheduler.isRunning()).toBe(true);
    release();
    await vi.waitFor(() => {
      expect(scheduler.isRunning()).toBe(false);
    });
    expect(await testDb().repos.count()).toBe(6);
  });

  it('answers accepted: false while another sync holds the lock', async () => {
    const lock = createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` });
    let release: () => void = () => undefined;
    const holding = lock.runExclusive(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const { router: messages } = router({ lock });

    const response = await messages.handle(
      { type: 'sync/start', payload: { mode: 'incremental' } },
      DASHBOARD,
    );
    release();
    await holding;

    expect(response).toEqual({ success: true, data: { accepted: false } });
  });

  it('answers errors.sync.noToken without a stored token', async () => {
    const { router: messages } = router({ getClient: () => Promise.resolve(null) });

    expect(
      await messages.handle({ type: 'sync/start', payload: { mode: 'full' } }, DASHBOARD),
    ).toEqual({ success: false, error: 'errors.sync.noToken' });
  });
});

describe('sync/cancel and sync/status', () => {
  it('answers accepted: false when no sync runs in the background', async () => {
    const { router: messages } = router();

    expect(await messages.handle({ type: 'sync/cancel', payload: {} }, DASHBOARD)).toEqual({
      success: true,
      data: { accepted: false },
    });
  });

  it('returns the state of each source and whether a sync runs', async () => {
    const { router: messages } = router();

    expect(await messages.handle({ type: 'sync/status', payload: {} }, DASHBOARD)).toEqual({
      success: true,
      data: {
        running: false,
        starred: initialSyncState('starred'),
        owned: initialSyncState('owned'),
      },
    });
  });
});

describe('repos/list', () => {
  it('returns a page of stored repositories in id order with the total', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(3), storedRepo(1), storedRepo(2)]);
    const { router: messages } = router();

    const response = await messages.handle(
      { type: 'repos/list', payload: { offset: 1, limit: 1 } },
      DASHBOARD,
    );

    expect(response).toEqual({ success: true, data: { total: 3, items: [storedRepo(2)] } });
  });

  it('pages by id after the last one seen, so a sync writing meanwhile moves nothing (L10)', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(3), storedRepo(1), storedRepo(2)]);
    const { router: messages } = router();

    const response = await messages.handle(
      { type: 'repos/list', payload: { offset: 0, limit: 5, afterId: 1 } },
      DASHBOARD,
    );

    expect(response).toEqual({
      success: true,
      data: { total: 3, items: [storedRepo(2), storedRepo(3)] },
    });
  });

  it('refuses a page larger than 500 records', async () => {
    const { router: messages } = router();

    expect(
      await messages.handle({ type: 'repos/list', payload: { offset: 0, limit: 501 } }, DASHBOARD),
    ).toEqual({ success: false, error: 'errors.messaging.invalid' });
  });

  it('refuses requests from github.com content scripts', async () => {
    const { router: messages } = router();
    const githubPage: SenderInfo = { id: fakeBrowser.runtime.id, url: 'https://github.com/x/y' };

    expect(
      await messages.handle({ type: 'repos/list', payload: { offset: 0, limit: 10 } }, githubPage),
    ).toEqual({ success: false, error: 'errors.messaging.forbidden' });
  });
});
