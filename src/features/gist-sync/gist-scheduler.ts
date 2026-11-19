// T8.07 (PRD 3.7): when Gist sync runs. Not built yet.
import type { AlarmsApi } from '@/features/corpus/sync-alarms';
import type { SyncLock } from '@/features/corpus/sync-lock';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { GistSyncOutcome } from './gist-sync';

export const ALARM_GIST_HOURLY = 'gist:hourly';
export const ALARM_GIST_DEBOUNCE = 'gist:debounce';
export const GIST_DEBOUNCE_MS = 30_000;
export const GIST_HOURLY_MINUTES = 60;

export type ScheduledOutcome = GistSyncOutcome | { readonly status: 'busy' };

export interface GistSchedulerDeps {
  readonly db?: RepoOrganizerDb;
  readonly alarms?: AlarmsApi;
  readonly lock?: SyncLock;
  /** One sync run (gist-sync.ts) with the stored token. */
  readonly sync?: () => Promise<GistSyncOutcome>;
  /** Calls back on every change of user data, from any context; returns a stop function. */
  readonly watch?: (onChange: () => void) => () => void;
  readonly clock?: Clock;
  readonly logger?: Logger;
}

export interface GistScheduler {
  readonly runNow: () => Promise<ScheduledOutcome>;
  readonly notifyChange: () => Promise<void>;
  readonly ensureAlarms: () => Promise<void>;
  readonly register: () => void;
  readonly idle: () => Promise<void>;
}

export const createGistScheduler: (deps?: GistSchedulerDeps) => GistScheduler = () => {
  throw new Error('Not built yet.');
};
