import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { CorpusSource } from './merge-repos';

export const MAX_VERIFIED_REMOVALS = 20;
export const GONE_RETENTION_MS = 30 * 24 * 60 * 60_000;

export type UserDataProbe = (ids: readonly number[]) => Promise<ReadonlySet<number>>;

export interface ReconcileDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly verifyLimit?: number;
  readonly hasUserData?: UserDataProbe;
}

export interface ReconcileResult {
  readonly candidates: number;
  readonly verified: number;
  readonly kept: number;
  readonly removed: number;
  readonly gone: number;
}

export function reconcileSource(
  deps: ReconcileDeps,
  source: CorpusSource,
  runId: string,
): Promise<ReconcileResult> {
  throw new Error(`not implemented: ${typeof deps} ${typeof source} ${typeof runId}`);
}

export function purgeGoneRepos(deps: ReconcileDeps): Promise<number> {
  throw new Error(`not implemented: ${typeof deps}`);
}
