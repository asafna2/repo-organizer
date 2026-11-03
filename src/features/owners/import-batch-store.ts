// The import batches (T7.23, FR-19). Stub: specified by import-batch-store.test.ts.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubRepoFields, ImportBatch, ImportItemStatus } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import { err, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { ImportPlan } from './import-plan';

export interface ImportBatchDeps extends UserStoreDeps {
  readonly clock?: Clock;
}

export interface ImportBatchStore {
  readonly get: (id: string) => Promise<ImportBatch | null>;
  readonly latestOf: (ownerLogin: string) => Promise<ImportBatch | null>;
  readonly withPending: () => Promise<readonly ImportBatch[]>;
  readonly deviceId: () => Promise<string>;
  readonly create: (plan: ImportPlan) => Promise<Result<ImportBatch, UserStoreError>>;
  readonly recordStarred: (
    batchId: string,
    repo: GitHubRepoFields,
  ) => Promise<Result<ImportBatch, UserStoreError>>;
  readonly setStatus: (
    batchId: string,
    repoIds: readonly number[],
    status: ImportItemStatus,
  ) => Promise<Result<ImportBatch, UserStoreError>>;
  readonly markUndone: (batchId: string) => Promise<Result<ImportBatch, UserStoreError>>;
}

const STUB: UserStoreError = { code: 'storage', messageKey: 'errors.userData.storage' };

export const createImportBatchStore: (
  db: RepoOrganizerDb,
  deps?: ImportBatchDeps,
) => ImportBatchStore = () => ({
  get: () => Promise.resolve(null),
  latestOf: () => Promise.resolve(null),
  withPending: () => Promise.resolve([]),
  deviceId: () => Promise.resolve(''),
  create: () => Promise.resolve(err(STUB)),
  recordStarred: () => Promise.resolve(err(STUB)),
  setStatus: () => Promise.resolve(err(STUB)),
  markUndone: () => Promise.resolve(err(STUB)),
});
