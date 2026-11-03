// Undo of an owner import (T7.23, FR-19). Stub: specified by undo-import.test.ts.
import type { GitHubClient } from '@/features/github-api/http-client';
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ImportBatch } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import { err, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { ImportBatchDeps, ImportBatchStore } from './import-batch-store';
import type { RunOutcome } from './import-runner';

export interface MarkerStorage {
  readonly get: (keys: string | null) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string) => Promise<void>;
}

export interface UndoDeps {
  readonly db: RepoOrganizerDb;
  readonly storeDeps: ImportBatchDeps;
  readonly store: ImportBatchStore;
  readonly client: () => Promise<GitHubClient | null>;
  readonly throttle: WriteThrottle;
  readonly clock: Clock;
  readonly storage: MarkerStorage;
  readonly maxWaitMs?: number;
  readonly logger?: Logger;
}

export const undoBlockOf: (
  batch: ImportBatch,
  deviceId: string,
  undoing: boolean,
) => MessageKey | null = () => null;

export const undoingBatches: (storage: MarkerStorage) => Promise<readonly string[]> = () =>
  Promise.resolve([]);

export const startUndo: (
  deps: UndoDeps,
  batchId: string,
) => Promise<Result<ImportBatch, MessageKey>> = () =>
  Promise.resolve(err('errors.ownerImport.batchNotFound'));

export const continueUndo: (deps: UndoDeps, batch: ImportBatch) => Promise<RunOutcome> = () =>
  Promise.resolve({ status: 'waiting', retryAt: 0 });
