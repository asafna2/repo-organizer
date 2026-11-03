import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SyncMode } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { CorpusSource } from './merge-repos';

export const CHECKPOINT_MAX_AGE_MS = 60 * 60_000;

export interface PageProgress {
  readonly source: CorpusSource;
  readonly mode: SyncMode;
  readonly runId: string;
  readonly pages: number;
  readonly items: number;
}

export interface CorpusSyncDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock?: Clock;
  readonly newRunId?: () => string;
  readonly logger?: Logger;
  readonly signal?: AbortSignal;
  readonly onPage?: (progress: PageProgress) => Promise<void>;
}

export interface SyncFailure {
  readonly code: string;
  readonly messageKey: MessageKey;
}

export type SourceOutcome =
  | {
      readonly status: 'completed';
      readonly source: CorpusSource;
      readonly mode: SyncMode;
      readonly pages: number;
      readonly items: number;
    }
  | { readonly status: 'cancelled'; readonly source: CorpusSource; readonly mode: SyncMode }
  | {
      readonly status: 'failed';
      readonly source: CorpusSource;
      readonly mode: SyncMode;
      readonly error: SyncFailure;
      readonly retryAt: number | null;
    };

export interface CorpusSyncResult {
  readonly status: 'completed' | 'failed' | 'cancelled' | 'idle';
  readonly outcomes: readonly SourceOutcome[];
  readonly retryAt: number | null;
  readonly error: SyncFailure | null;
}

export function runFullSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  throw new Error(`not implemented: ${typeof deps}`);
}

export function resumeSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  throw new Error(`not implemented: ${typeof deps}`);
}

export function runIncrementalSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  throw new Error(`not implemented: ${typeof deps}`);
}
