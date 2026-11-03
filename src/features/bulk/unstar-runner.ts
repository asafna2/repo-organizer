// The unstar runner (T6.07, T6.13).
import type { ActionFailure } from '@/features/saved/star-repo';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { BulkPlan } from './bulk-types';
import type { UndoLogDeps } from './undo-log';

export const UNSTAR_INTERVAL_MS = 1000;

export interface UnstarDeps extends UndoLogDeps {
  readonly client: () => Promise<GitHubClient | null>;
  readonly canWriteStars: boolean;
  readonly wait?: ((ms: number) => Promise<void>) | undefined;
  readonly signal?: AbortSignal;
  readonly onProgress?: (completed: number, total: number) => void;
}

export interface RepoFailure {
  readonly repoId: number;
  readonly fullName: string;
  readonly failure: ActionFailure;
}

export interface UnstarReport {
  readonly entryId: string | null;
  readonly done: readonly number[];
  readonly failed: readonly RepoFailure[];
  readonly notAttempted: readonly number[];
  readonly stoppedBy: ActionFailure | null;
}

export interface RestarReport {
  readonly restarred: readonly number[];
  readonly failed: readonly RepoFailure[];
  readonly stale: readonly number[];
  readonly notAttempted: readonly number[];
  readonly stoppedBy: ActionFailure | null;
}

export interface UnstarError {
  readonly code: 'no-permission' | 'no-token' | 'not-unstar' | 'gone';
  readonly messageKey: MessageKey;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const runUnstar: (
  db: RepoOrganizerDb,
  plan: BulkPlan,
  deps: UnstarDeps,
) => Promise<Result<UnstarReport, UnstarError>> = notImplemented;

export const undoUnstar: (
  db: RepoOrganizerDb,
  entryId: string,
  deps: UnstarDeps,
) => Promise<Result<RestarReport, UnstarError>> = notImplemented;
