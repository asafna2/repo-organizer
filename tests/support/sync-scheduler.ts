import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createSyncLock } from '../../src/features/corpus/sync-lock';
import {
  createSyncScheduler,
  type SchedulerDeps,
  type SyncScheduler,
} from '../../src/features/corpus/sync-scheduler';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { createLogger } from '../../src/shared/logger';
import { manualClock } from '../../src/shared/time/clock';
import { restRepoJson, starredItemsJson } from '../fixtures/corpus';
import { starredHandler, userReposHandler } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { SYNC_NOW, requestLog } from './corpus-sync';
import { testClient } from './github-client';

// Shared helpers for the sync scheduler tests.

/** An alarm event as the browser delivers it. */
export function fired(name: string) {
  return { name, scheduledTime: SYNC_NOW, persistAcrossSessions: false };
}

/** A scheduler on the test database, the fake alarms, the test API and a manual clock. */
export function testScheduler(
  db: RepoOrganizerDb,
  overrides: Partial<SchedulerDeps> = {},
): SyncScheduler {
  let runs = 0;
  // The client and the scheduler share one clock, as in production.
  const clock = manualClock(SYNC_NOW);
  return createSyncScheduler({
    db,
    alarms: fakeBrowser.alarms,
    getClient: () => Promise.resolve(testClient({ clock: clock })),
    lock: createSyncLock({ name: `corpus-sync-test-${crypto.randomUUID()}` }),
    clock: clock,
    logger: createLogger({ dev: false }),
    newRunId: () => {
      runs += 1;
      return `run-${String(runs)}`;
    },
    ...overrides,
  });
}

/** Serves `stars` starred repositories and one owned one; returns the pages each list served. */
export function serveCorpus(stars = 3) {
  const starred = requestLog();
  const owned = requestLog();
  server.use(
    starredHandler(starredItemsJson(stars), { onRequest: starred.onRequest }),
    userReposHandler([restRepoJson(900)], { onRequest: owned.onRequest }),
  );
  return { starred: starred.pages, owned: owned.pages };
}

export async function alarmNames(): Promise<readonly string[]> {
  return (await fakeBrowser.alarms.getAll()).map((alarm) => alarm.name).toSorted();
}
