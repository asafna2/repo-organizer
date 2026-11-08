// Round 3, the user's item 17 (T11.06 brought forward): the status of the viewer's own forks.
// Not written yet: see fork-refresh.test.ts.
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';

/** A fork's status is checked again once it is this old: the daily full sync, with some slack. */
export const FORK_STALE_AFTER_MS = 23 * 60 * 60_000;

export interface ForkRefreshDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock: Clock;
  readonly logger?: Logger;
  readonly signal?: AbortSignal;
  /** Forks checked in one run at most. */
  readonly maxForks?: number;
  /** The run ends once GitHub says fewer requests than this are left. */
  readonly minRemaining?: number;
}

export interface ForkRefreshOptions {
  /** Checks fresh forks too (the person asked). */
  readonly force?: boolean;
  /** Only these forks. */
  readonly repoIds?: readonly number[];
}

export interface ForkRefreshResult {
  readonly targets: number;
  readonly checked: number;
  readonly failed: number;
  /** A rate limit, a low budget or a stop ended the run early. */
  readonly stopped: boolean;
}

export function refreshForkStatus(
  deps: ForkRefreshDeps,
  options: ForkRefreshOptions = {},
): Promise<ForkRefreshResult> {
  return Promise.resolve({
    targets: options.repoIds?.length ?? 0,
    checked: 0,
    failed: 0,
    stopped: deps.signal?.aborted === true,
  });
}
