import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson, starredItemsJson } from '../../../tests/fixtures/corpus';
import { refreshedFields, repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import {
  graphqlHandler,
  graphqlJson,
  graphqlLog,
  repoGraphHandler,
} from '../../../tests/msw/handlers/github-graphql';
import { starredHandler, userReposHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { failOnce, seedState, setupTestDb, syncDeps } from '../../../tests/support/corpus-sync';
import { testGraphQLClient } from '../../../tests/support/github-client';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createSavedStore } from '@/features/saved/saved-store';
import { initialSyncState } from '@/shared/db/schema';
import type { Repo } from '@/shared/db/types';
import { resumeSync, runFullSync, runIncrementalSync } from './corpus-sync';
import { createRepoStore } from './repo-store';

// T3.24, D16: the saved repositories are refreshed over GraphQL with the full reconcile, after a
// full sync whose sources all completed without skipped items. A failed refresh changes nothing
// and leaves the sync completed: the next full sync tries again.
const testDb = setupTestDb();
const SAVED_ID = 501;

/** The `repos` row the refresh writes for the saved repository. */
const refreshedRow: Repo = {
  ...refreshedFields(SAVED_ID),
  starredAt: null,
  sources: { starred: false, owned: false },
  seen: { starredRunId: null, ownedRunId: null },
  status: 'active',
  goneAt: null,
};

async function saveOne(): Promise<void> {
  const saved = createSavedStore(testDb(), testStoreDeps(testDb()));
  await saved.save({
    repoId: SAVED_ID,
    nodeId: `R_example_${String(SAVED_ID)}`,
    fullName: `example-org/saved-${String(SAVED_ID)}`,
  });
}

/** GitHub's GraphQL endpoint, which knows the saved repository; returns the bodies it saw. */
function serveGraph() {
  const log = graphqlLog();
  server.use(repoGraphHandler(repoGraph([repoNodeJson(SAVED_ID)]), log.onRequest));
  return log.bodies;
}

function withGraphQL() {
  return syncDeps(testDb(), { graphql: testGraphQLClient() });
}

describe('the saved repository refresh in the full sync (T3.24)', () => {
  it('refreshes the saved repositories after a complete clean full sync', async () => {
    await saveOne();
    server.use(starredHandler(starredItemsJson(3)), userReposHandler([restRepoJson(900)]));
    const requests = serveGraph();

    const result = await runFullSync(withGraphQL());

    expect(result.status).toBe('completed');
    expect(requests()).toHaveLength(1);
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toEqual(refreshedRow);
  });

  it('does not refresh after a run that skipped an item it could not identify', async () => {
    await saveOne();
    server.use(
      starredHandler([]),
      userReposHandler([restRepoJson(1), { ...restRepoJson(3), id: 'not-a-number' }]),
    );
    const requests = serveGraph();

    const result = await runFullSync(withGraphQL());

    expect(result.status).toBe('completed');
    expect(requests()).toEqual([]);
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toBeNull();
  });

  it('waits for the interrupted run, and refreshes when its resume completes', async () => {
    await saveOne();
    server.use(starredHandler(starredItemsJson(250)), userReposHandler([]));
    failOnce('/user/starred', 2, () => HttpResponse.error());
    const requests = serveGraph();

    expect((await runFullSync(withGraphQL())).status).toBe('failed');
    expect(requests()).toEqual([]);

    expect((await resumeSync(withGraphQL())).status).toBe('completed');
    expect(requests()).toHaveLength(1);
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toEqual(refreshedRow);
  });

  it('keeps the sync completed and changes nothing when the refresh fails', async () => {
    await saveOne();
    server.use(
      starredHandler(starredItemsJson(3)),
      userReposHandler([]),
      graphqlHandler(() => graphqlJson({ message: 'Server error' }, 502)),
    );

    const result = await runFullSync(withGraphQL());

    expect(result).toMatchObject({ status: 'completed', error: null });
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toBeNull();
  });

  it('does not refresh after an incremental sync, or without a GraphQL client', async () => {
    await saveOne();
    await seedState(testDb(), {
      ...initialSyncState('starred'),
      lastFullAt: '2026-11-03T09:00:00Z',
    });
    server.use(starredHandler(starredItemsJson(3)), userReposHandler([]));
    const requests = serveGraph();

    expect((await runIncrementalSync(withGraphQL())).status).toBe('completed');
    expect((await runFullSync(syncDeps(testDb()))).status).toBe('completed');

    expect(requests()).toEqual([]);
    expect(await createRepoStore(testDb()).findById(SAVED_ID)).toBeNull();
  });
});
