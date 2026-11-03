import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SyncState } from '@/shared/db/types';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { CorpusSyncResult } from './corpus-sync';
import type { SyncLock } from './sync-lock';
import type { ProgressReporter } from './sync-progress';

export const ALARM_INCREMENTAL = 'sync:incremental';
export const ALARM_FULL = 'sync:full';
export const ALARM_RESUME = 'sync:resume';
export const INCREMENTAL_PERIOD_MINUTES = 6 * 60;
export const FULL_PERIOD_MINUTES = 24 * 60;
export const RESUME_PERIOD_MINUTES = 1;
export const STARTUP_FULL_AFTER_MS = 12 * 60 * 60_000;

export interface AlarmInfo {
  readonly name: string;
  readonly scheduledTime: number;
  readonly periodInMinutes?: number;
}

export interface AlarmsApi {
  readonly create: (
    name: string,
    info: { delayInMinutes?: number; periodInMinutes?: number; when?: number },
  ) => Promise<void>;
  readonly get: (name: string) => Promise<AlarmInfo | undefined>;
  readonly clear: (name: string) => Promise<boolean>;
}

export interface SchedulerDeps {
  readonly db?: RepoOrganizerDb;
  readonly alarms?: AlarmsApi;
  readonly getClient?: () => Promise<GitHubClient | null>;
  readonly lock?: SyncLock;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly progress?: ProgressReporter;
  readonly newRunId?: () => string;
}

export type SyncKind = 'full' | 'incremental' | 'resume';

export type StartOutcome =
  | { readonly status: 'started'; readonly done: Promise<CorpusSyncResult> }
  | { readonly status: 'busy' }
  | { readonly status: 'no-token' }
  | { readonly status: 'blocked' };

export interface SyncStatusSnapshot {
  readonly running: boolean;
  readonly starred: SyncState;
  readonly owned: SyncState;
}

export interface SyncScheduler {
  readonly ensureAlarms: () => Promise<void>;
  readonly start: (kind: SyncKind) => Promise<StartOutcome>;
  readonly cancel: () => boolean;
  readonly isRunning: () => boolean;
  readonly status: () => Promise<SyncStatusSnapshot>;
  readonly register: () => void;
  readonly idle: () => Promise<void>;
}

export function createSyncScheduler(deps: SchedulerDeps = {}): SyncScheduler {
  throw new Error(`not implemented: ${typeof deps}`);
}
