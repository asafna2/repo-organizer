import type { Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';

export interface RateBudget {
  readonly limit: number;
  readonly remaining: number;
  readonly resetAt: number;
}

export function fetchRateBudget(client: GitHubClient): Promise<Result<RateBudget, GitHubApiError>> {
  throw new Error(`not implemented: ${typeof client}`);
}

export function freePercent(budget: RateBudget): number {
  throw new Error(`not implemented: ${typeof budget}`);
}
