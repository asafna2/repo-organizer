// The star writes of an owner import (T7.23, FR-19). Stub: specified by import-runner.test.ts.
import type { GitHubClient } from '@/features/github-api/http-client';
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { GitHubRepoFields, ImportBatch } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { ImportBatchStore } from './import-batch-store';

export const IMPORT_MAX_WAIT_MS = 10_000;
export const RETRY_SOON_MS = 60_000;

export interface ImportRunDeps {
  readonly store: ImportBatchStore;
  readonly client: () => Promise<GitHubClient | null>;
  readonly canWriteStars: () => Promise<boolean>;
  readonly throttle: WriteThrottle;
  readonly clock: Clock;
  readonly maxWaitMs?: number;
  readonly logger?: Logger;
}

export type RunOutcome =
  | { readonly status: 'done' }
  | { readonly status: 'waiting'; readonly retryAt: number }
  | { readonly status: 'stopped'; readonly messageKey: MessageKey };

export const runBatchStars: (
  deps: ImportRunDeps,
  batch: ImportBatch,
  known?: ReadonlyMap<number, GitHubRepoFields>,
) => Promise<RunOutcome> = () => Promise.resolve({ status: 'waiting', retryAt: 0 });
