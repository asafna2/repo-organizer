// The 30-second debounce of Gist sync (PRD 3.7, T8.07). Every change of user data, while the
// sync is on, moves the one-shot `gist:debounce` alarm to 30 seconds from now; the background
// runs a sync when it fires (gist-scheduler.ts). Extension pages write IndexedDB themselves, and
// a stopped MV3 service worker hears no BroadcastChannel event, so each page arms the alarm on
// its own writes (`watchForGistDebounce`, from the page's entrypoint): an alarm wakes the worker.
// The background arms it for the writes it makes. Off means no alarm.
import { browser } from 'wxt/browser';
import type { AlarmsApi } from '@/features/corpus/sync-alarms';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';
import { loadGistState } from './gist-state-store';
import { watchUserData } from './gist-watch';

export const ALARM_GIST_DEBOUNCE = 'gist:debounce';
export const GIST_DEBOUNCE_MS = 30_000;

export interface DebounceDeps {
  readonly db?: RepoOrganizerDb;
  readonly alarms?: AlarmsApi;
  readonly clock?: Clock;
  readonly logger?: Logger;
  /** Calls back on every change of user data; `watchUserData` by default. */
  readonly watch?: (onChange: () => void) => () => void;
}

/** Moves the debounce alarm to 30 seconds from now, while the sync is on. */
export async function armGistDebounce(deps: DebounceDeps = {}): Promise<void> {
  const db = deps.db ?? getDb();
  if ((await loadGistState(db)).enabled) {
    const clock = deps.clock ?? systemClock;
    await (deps.alarms ?? browser.alarms).create(ALARM_GIST_DEBOUNCE, {
      when: clock.now() + GIST_DEBOUNCE_MS,
    });
  }
}

/** For an extension page: arms the debounce after each of its user data writes. */
export function watchForGistDebounce(deps: DebounceDeps = {}): () => void {
  const watch = deps.watch ?? watchUserData;
  return watch(() => {
    armGistDebounce(deps).catch(() => {
      (deps.logger ?? sharedLogger).warn('The Gist sync debounce could not be set.');
    });
  });
}
