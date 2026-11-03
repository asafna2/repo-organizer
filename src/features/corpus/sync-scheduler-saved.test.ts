import { describe, expect, it } from 'vitest';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { graphqlLog, repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { serveCorpus, testScheduler } from '../../../tests/support/sync-scheduler';
import { testStoreDeps } from '../../../tests/support/user-data';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { createSavedStore } from '@/features/saved/saved-store';
import { createRepoStore } from './repo-store';
import { storedTokenGraphQLClient } from './sync-scheduler';

// T3.24: the scheduler gives the full sync a GraphQL client for the saved repository refresh,
// built from the stored token on the REST client's API base, so both reach the same host (M1).
const testDb = setupTestDb();
const SAVED_ID = 501;

async function storeTestToken(): Promise<void> {
  const token = parseToken('fake_token_for_tests_0003');
  if (!token.success) {
    throw new Error('The test token is invalid.');
  }
  await createTokenStore().saveToken(token.data);
}

async function saveOne(): Promise<void> {
  await createSavedStore(testDb(), testStoreDeps(testDb())).save({
    repoId: SAVED_ID,
    nodeId: `R_example_${String(SAVED_ID)}`,
    fullName: `example-org/saved-${String(SAVED_ID)}`,
  });
}

function serveGraph() {
  const log = graphqlLog();
  server.use(repoGraphHandler(repoGraph([repoNodeJson(SAVED_ID)]), log.onRequest));
  return log.bodies;
}

async function fullSync(): Promise<string | null> {
  const started = await testScheduler(testDb()).start('full');
  return started.status === 'started' ? (await started.done).status : null;
}

describe('storedTokenGraphQLClient', () => {
  it('builds no client while no token is stored', async () => {
    expect(await storedTokenGraphQLClient(testClient())).toBeNull();
  });

  it('builds a client on the API base of the REST client once a token is stored', async () => {
    await storeTestToken();

    const client = await storedTokenGraphQLClient(testClient());

    expect(client?.endpoint).toBe(`${TEST_API}/graphql`);
  });
});

describe('the scheduler and the saved repository refresh', () => {
  it('refreshes the saved repositories after a full sync, with the stored token', async () => {
    await storeTestToken();
    await saveOne();
    serveCorpus();
    const requests = serveGraph();

    expect(await fullSync()).toBe('completed');

    expect(requests()).toHaveLength(1);
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toMatchObject({
      fullName: `example-org/saved-${String(SAVED_ID)}`,
      status: 'active',
    });
  });

  it('syncs without the refresh when no GraphQL client can be built', async () => {
    await saveOne();
    serveCorpus();
    const requests = serveGraph();

    expect(await fullSync()).toBe('completed');

    expect(requests()).toEqual([]);
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toBeNull();
  });
});
