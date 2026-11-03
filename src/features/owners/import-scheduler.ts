// The resume of owner imports (T7.23, FR-19). Stub: specified by import-scheduler.test.ts.
import type { SyncLock } from '@/features/corpus/sync-lock';
import type { AlarmsApi } from '@/features/corpus/sync-alarms';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubRepoFields } from '@/shared/db/types';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { ImportBatchDeps, ImportBatchStore } from './import-batch-store';
import type { MarkerStorage, UndoDeps } from './undo-import';

export const ALARM_IMPORT_RESUME = 'import:resume';
export const IMPORT_RESUME_PERIOD_MINUTES = 1;

export interface ImportSchedulerDeps {
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: ImportBatchDeps;
  readonly alarms?: AlarmsApi;
  readonly client?: () => Promise<GitHubClient | null>;
  readonly canWriteStars?: () => Promise<boolean>;
  readonly throttle?: WriteThrottle;
  readonly storage?: MarkerStorage;
  readonly lock?: SyncLock;
  readonly clock?: Clock;
  readonly logger?: Logger;
}

export type PendingOutcome =
  | { readonly status: 'done' }
  | { readonly status: 'waiting'; readonly retryAt: number }
  | { readonly status: 'busy' };

export interface ImportScheduler {
  readonly store: ImportBatchStore;
  readonly undoDeps: UndoDeps;
  readonly throttle: WriteThrottle;
  readonly runPending: (known?: ReadonlyMap<number, GitHubRepoFields>) => Promise<PendingOutcome>;
  readonly kick: (known?: ReadonlyMap<number, GitHubRepoFields>) => void;
  readonly ensureAlarm: () => Promise<void>;
  readonly register: () => void;
  readonly idle: () => Promise<void>;
}

export const createImportScheduler: (deps?: ImportSchedulerDeps) => ImportScheduler = () => {
  throw new Error('Not built yet.');
};
