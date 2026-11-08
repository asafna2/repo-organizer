// Round 3, the user's item 17 (T11.06 brought forward): how one of the viewer's forks stands
// against its upstream. Not written yet: see fork-compare-api.test.ts.
import type { ForkState } from '@/shared/db/types';
import { err, type Result } from '@/shared/result';
import { GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';

export interface ForkComparison {
  readonly parentFullName: string | null;
  readonly state: ForkState | null;
  readonly aheadBy: number;
  readonly behindBy: number;
  /** `x-ratelimit-remaining` of the last answer, or null. */
  readonly rateRemaining: number | null;
}

export function comparePath(parent: string, base: string, owner: string, head: string): string {
  return `/repos/${parent}/compare/${base}...${owner}:${head}`;
}

export function compareForkWithParent(
  client: GitHubClient,
  fullName: string,
): Promise<Result<ForkComparison, GitHubApiError>> {
  return Promise.resolve(err(new GitHubValidationError([client.baseUrl, fullName])));
}
