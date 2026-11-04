import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { testClient } from '../../../tests/support/github-client';
import { createTokenStore } from '@/features/auth/token-store';
import { parseToken } from '@/features/auth/token-schema';
import { GitHubSecondaryRateLimitError } from '@/features/github-api/errors';
import { starRepo } from '@/features/github-api/starred-api';
import {
  WRITE_RETRY,
  storedTokenClient,
  storedTokenGraphQLClient,
  storedWriteClient,
} from './sync-clients';

// PRD 3.10, T3.24, T7.23: the GitHub clients are built from the token in storage.local, and there
// is none without a stored token. The write client never retries a secondary limit in place: its
// first 403 goes back to the caller, so the shared write bucket pauses every writer for it. The
// GraphQL client reaches the host of the REST client. The test build points the API base at the
// msw host, so no request leaves the process.

async function storeToken(): Promise<void> {
  const token = parseToken('fake_token_for_tests_0003');
  if (!token.success) {
    throw new Error('The test token is invalid.');
  }
  await createTokenStore().saveToken(token.data);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the stored GitHub clients', () => {
  it('builds no client while no token is stored', async () => {
    expect(await storedTokenClient()).toBeNull();
    expect(await storedWriteClient()).toBeNull();
    expect(await storedTokenGraphQLClient(testClient())).toBeNull();
  });

  it('sends a write once when GitHub answers a secondary limit, with no retry in place', async () => {
    vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
    await storeToken();
    let calls = 0;
    server.use(
      http.put(`${TEST_API}/user/starred/:owner/:repo`, () => {
        calls += 1;
        return HttpResponse.json(
          { message: 'You have exceeded a secondary rate limit.' },
          { status: 403, headers: { 'retry-after': '1' } },
        );
      }),
    );
    const client = await storedWriteClient();
    if (client === null) {
      throw new Error('The write client was not built.');
    }

    const result = await starRepo(client, 'example-org/atlas-00000');

    expect(client.baseUrl).toBe(TEST_API);
    expect(result.success ? null : result.error).toBeInstanceOf(GitHubSecondaryRateLimitError);
    expect(calls).toBe(1);
    expect(WRITE_RETRY).toEqual({ maxRetries: 0, maxWaitMs: 0 });
  });

  it('builds the GraphQL client on the REST client host once a token is stored', async () => {
    await storeToken();

    const graphql = await storedTokenGraphQLClient(testClient());

    expect(graphql?.endpoint).toBe(`${TEST_API}/graphql`);
  });
});
