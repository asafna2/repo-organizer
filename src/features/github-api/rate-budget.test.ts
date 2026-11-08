import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { testClient } from '../../../tests/support/github-client';
import { GitHubAuthError, GitHubValidationError } from './errors';
import { fetchRateBudget, freePercent } from './rate-budget';

function rateLimitBody(core: Record<string, unknown>) {
  return {
    resources: { core, search: { limit: 30, remaining: 30, reset: 1_900_000_000, used: 0 } },
    rate: core,
  };
}

describe('fetchRateBudget', () => {
  it('reads resources.core of GET /rate_limit (GNF Q3)', async () => {
    server.use(
      http.get(`${TEST_API}/rate_limit`, () =>
        HttpResponse.json(
          rateLimitBody({ limit: 5000, remaining: 4950, reset: 1_900_000_000, used: 50 }),
        ),
      ),
    );

    expect(await fetchRateBudget(testClient())).toEqual({
      success: true,
      data: { limit: 5000, remaining: 4950, resetAt: 1_900_000_000_000 },
    });
  });

  it('rejects a body without the core resource', async () => {
    server.use(http.get(`${TEST_API}/rate_limit`, () => HttpResponse.json({ rate: {} })));

    const result = await fetchRateBudget(testClient());

    expect(result.success).toBe(false);
    expect(result.success ? null : result.error).toBeInstanceOf(GitHubValidationError);
  });

  it('passes a rejected token on as an auth error', async () => {
    server.use(
      http.get(`${TEST_API}/rate_limit`, () =>
        HttpResponse.json({ message: 'Bad credentials' }, { status: 401 }),
      ),
    );

    const result = await fetchRateBudget(testClient());

    expect(result.success ? null : result.error).toBeInstanceOf(GitHubAuthError);
  });
});

describe('freePercent', () => {
  it('is the share of the hourly budget that is left, rounded down', () => {
    expect(freePercent({ limit: 5000, remaining: 4950, resetAt: 0 })).toBe(99);
    expect(freePercent({ limit: 5000, remaining: 0, resetAt: 0 })).toBe(0);
    expect(freePercent({ limit: 5000, remaining: 5000, resetAt: 0 })).toBe(100);
  });

  it('never divides by zero or leaves 0 to 100', () => {
    expect(freePercent({ limit: 0, remaining: 0, resetAt: 0 })).toBe(0);
    expect(freePercent({ limit: 10, remaining: 20, resetAt: 0 })).toBe(100);
  });
});
