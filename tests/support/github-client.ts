import { http, HttpResponse, type JsonBodyType } from 'msw';
import { vi } from 'vitest';
import {
  createGitHubClient,
  type GitHubClient,
  type GitHubClientOptions,
} from '../../src/features/github-api/http-client';
import type { GitHubApiError } from '../../src/features/github-api/errors';
import {
  createGraphQLClient,
  type GraphQLClient,
  type GraphQLClientOptions,
} from '../../src/features/github-api/graphql-client';
import type { Result } from '../../src/shared/result';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';

// Shared helpers for tests of the GitHub client and the API modules built on it.

/** A fake token without a real GitHub prefix (PRD 3.10: gitleaks stays quiet). */
export const TEST_TOKEN = 'fake_token_for_tests_0001';

export function noWait(): (ms: number) => Promise<void> {
  return vi.fn<(ms: number) => Promise<void>>(() => Promise.resolve());
}

/** A client on the synthetic test host that never really waits. */
export function testClient(overrides: Partial<GitHubClientOptions> = {}): GitHubClient {
  return createGitHubClient({ token: TEST_TOKEN, baseUrl: TEST_API, wait: noWait(), ...overrides });
}

/** A GraphQL client on the synthetic test host (POST /graphql there). */
export function testGraphQLClient(overrides: Partial<GraphQLClientOptions> = {}): GraphQLClient {
  return createGraphQLClient({ token: TEST_TOKEN, baseUrl: TEST_API, ...overrides });
}

export function answer(
  status: number,
  body: JsonBodyType = null,
  headers: Record<string, string> = {},
): Response {
  return HttpResponse.json(body, { status, headers });
}

/** Serves the given responses in order, then repeats the last one; returns a call counter. */
export function sequence(path: string, responses: readonly (() => Response)[]): () => number {
  let calls = 0;
  server.use(
    http.get(`${TEST_API}${path}`, () => {
      const next = responses[Math.min(calls, responses.length - 1)];
      calls += 1;
      return next === undefined ? answer(500) : next();
    }),
  );
  return () => calls;
}

export async function failureOf<T>(
  promise: Promise<Result<T, GitHubApiError>>,
): Promise<GitHubApiError> {
  const result = await promise;
  if (result.success) {
    throw new Error('Expected a failure.');
  }
  return result.error;
}

export async function successOf<T, E>(promise: Promise<Result<T, E>>): Promise<T> {
  const result = await promise;
  if (!result.success) {
    throw new Error('Expected a success.');
  }
  return result.data;
}
