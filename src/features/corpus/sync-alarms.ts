// The sync alarms (PRD 3.5, D16, deviation 3 of section 4): `sync:incremental` every 6 hours,
// `sync:full` once a day, and `sync:resume` every minute while a full run is unfinished (it
// continues from the checkpoint when the service worker was stopped). Alarms may not survive a
// restart (A1), so `ensureAlarms` runs on onInstalled and onStartup.
import type { SyncState } from '@/shared/db/types';
import { CORPUS_SOURCES, isUnfinished, type CorpusSyncResult } from './corpus-sync';
import type { SyncStateStore } from './sync-state-store';

export const ALARM_INCREMENTAL = 'sync:incremental';
export const ALARM_FULL = 'sync:full';
export const ALARM_RESUME = 'sync:resume';
/** One-shot: a scheduled full sync that found the lock taken tries again (review M3). */
export const ALARM_FULL_RETRY = 'sync:full-retry';
export const INCREMENTAL_PERIOD_MINUTES = 6 * 60;
export const FULL_PERIOD_MINUTES = 24 * 60;
export const RESUME_PERIOD_MINUTES = 1;
export const FULL_RETRY_DELAY_MS = 5 * 60_000;

export interface AlarmInfo {
  readonly name: string;
  readonly scheduledTime: number;
  readonly periodInMinutes?: number;
}

/** The part of `browser.alarms` the scheduler uses. */
export interface AlarmsApi {
  readonly create: (
    name: string,
    info: { delayInMinutes?: number; periodInMinutes?: number; when?: number },
  ) => Promise<void>;
  readonly get: (name: string) => Promise<AlarmInfo | undefined>;
  readonly clear: (name: string) => Promise<boolean>;
}

/**
 * A run that stopped on a 401: scheduled syncs wait until the user starts one. Only a stopped run
 * blocks; a run that the user started again, then cancelled or lost to a stopped worker, does not
 * (review M2).
 */
export function isAuthBlocked(states: readonly SyncState[]): boolean {
  return states.some((state) => state.phase === 'error' && state.lastError?.code === 'auth');
}

export async function ensurePeriodic(
  alarms: AlarmsApi,
  name: string,
  minutes: number,
): Promise<void> {
  const existing = await alarms.get(name);
  if (existing?.periodInMinutes !== minutes) {
    await alarms.create(name, { delayInMinutes: minutes, periodInMinutes: minutes });
  }
}

export async function ensureAlarms(alarms: AlarmsApi, states: SyncStateStore): Promise<void> {
  await ensurePeriodic(alarms, ALARM_INCREMENTAL, INCREMENTAL_PERIOD_MINUTES);
  await ensurePeriodic(alarms, ALARM_FULL, FULL_PERIOD_MINUTES);
  const stored = await states.loadMany(CORPUS_SOURCES);
  if (stored.some(isUnfinished) && !isAuthBlocked(stored)) {
    await ensurePeriodic(alarms, ALARM_RESUME, RESUME_PERIOD_MINUTES);
  } else {
    await alarms.clear(ALARM_RESUME);
  }
}

/** After a run: resume at the retry time while a full run is unfinished, else no resume alarm. */
export async function scheduleResume(
  alarms: AlarmsApi,
  states: SyncStateStore,
  result: CorpusSyncResult,
): Promise<void> {
  const stored = await states.loadMany(CORPUS_SOURCES);
  if (result.status === 'failed' && result.retryAt !== null && stored.some(isUnfinished)) {
    await alarms.create(ALARM_RESUME, {
      when: result.retryAt,
      periodInMinutes: RESUME_PERIOD_MINUTES,
    });
  } else {
    await alarms.clear(ALARM_RESUME);
  }
}
