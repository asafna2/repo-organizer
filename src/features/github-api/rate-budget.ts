// The hourly REST budget for the dashboard (Phase 2, step 6): `GET /rate_limit` and its
// `resources.core` [GNF Q3]. The call itself does not count against the limit.
import { z } from 'zod';
import { map, type Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';

export interface RateBudget {
  readonly limit: number;
  readonly remaining: number;
  /** When the hourly window resets, in epoch milliseconds (`reset` is in seconds). */
  readonly resetAt: number;
}

const count = z.number().int().nonnegative();

const rateLimitSchema = z.object({
  resources: z.object({
    core: z.object({ limit: count, remaining: count, reset: count }),
  }),
});

export async function fetchRateBudget(
  client: GitHubClient,
): Promise<Result<RateBudget, GitHubApiError>> {
  const response = await client.getJson('/rate_limit', rateLimitSchema);
  return map(response, ({ data }) => ({
    limit: data.resources.core.limit,
    remaining: data.resources.core.remaining,
    resetAt: data.resources.core.reset * 1000,
  }));
}

/** The share of the budget left, 0 to 100, rounded down. */
export function freePercent(budget: RateBudget): number {
  if (budget.limit <= 0) {
    return 0;
  }
  return Math.min(100, Math.floor((budget.remaining / budget.limit) * 100));
}
