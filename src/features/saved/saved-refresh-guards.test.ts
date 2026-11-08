import { describe, expect, it } from 'vitest';
import { refreshedFields, repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import {
  answerFromGraph,
  graphqlHandler,
  graphqlLog,
  repoGraphHandler,
} from '../../../tests/msw/handlers/github-graphql';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { SYNC_NOW, setupTestDb } from '../../../tests/support/corpus-sync';
import { failureOf } from '../../../tests/support/export-import';
import { TEST_TOKEN, successOf } from '../../../tests/support/github-client';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createGraphQLClient } from '@/features/github-api/graphql-client';
import type { Repo } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { fixedClock } from '@/shared/time/clock';
import { createSavedStore } from './saved-store';
import { refreshSavedRepos, type SavedRefreshDeps } from './saved-refresh';

// The guards of the saved refresh (reviews L1, L2): "Stop" or a disconnect ends it between
// requests and nothing is written; and when most of a large refresh comes back missing (a GitHub
// incident, an SSO or IP block, another account's token), nothing is marked gone.
const testDb = setupTestDb();
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

function deps(overrides: Partial<SavedRefreshDeps> = {}): SavedRefreshDeps {
  return {
    db: testDb(),
    client: createGraphQLClient({ token: TEST_TOKEN, baseUrl: TEST_API }),
    clock: fixedClock(SYNC_NOW),
    logger: createLogger({ dev: false }),
    ...overrides,
  };
}

function savedRow(id: number): Repo {
  return {
    ...refreshedFields(id),
    starredAt: null,
    sources: { starred: false, owned: false },
    seen: { starredRunId: null, ownedRunId: null },
    status: 'active',
    goneAt: null,
  };
}

async function saveWithRows(ids: readonly number[]): Promise<void> {
  const saved = createSavedStore(testDb(), testStoreDeps(testDb()));
  for (const id of ids) {
    await saved.save({
      repoId: id,
      nodeId: `R_example_${String(id)}`,
      fullName: `example-org/s-${String(id)}`,
    });
  }
  await testDb().repos.bulkPut(ids.map(savedRow));
}

describe('saved-refresh: stop (review L1)', () => {
  it('sends nothing and writes nothing when the run is already stopped', async () => {
    await saveWithRows([1, 2]);
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(1), repoNodeJson(2)]), log.onRequest));
    const controller = new AbortController();
    controller.abort();

    expect(await failureOf(refreshSavedRepos(deps({ signal: controller.signal })))).toMatchObject({
      code: 'network',
      aborted: true,
    });
    expect(log.bodies()).toHaveLength(0);
  });

  it('stops between requests and writes nothing when the run stops during the refresh', async () => {
    const ids = range(1, 150);
    await saveWithRows(ids);
    const before = await testDb().repos.toArray();
    const graph = repoGraph(ids.map((id) => repoNodeJson(id, { description: 'fresh' })));
    const controller = new AbortController();
    let requests = 0;
    server.use(
      graphqlHandler((body) => {
        requests += 1;
        controller.abort();
        return answerFromGraph(graph, body);
      }),
    );

    const result = await refreshSavedRepos(deps({ signal: controller.signal }));

    expect(result.success).toBe(false);
    expect(requests).toBe(1);
    expect(await testDb().repos.toArray()).toEqual(before);
  });
});

describe('saved-refresh: missing budget (review L2)', () => {
  it('marks nothing gone when more than half of over 20 repositories come back missing', async () => {
    const ids = range(1, 30);
    await saveWithRows(ids);
    const logger = createLogger({ dev: false });
    server.use(repoGraphHandler(repoGraph(range(1, 10).map((id) => repoNodeJson(id)))));

    const result = await successOf(refreshSavedRepos(deps({ logger })));

    expect(result).toMatchObject({ targets: 30, refreshed: 10, gone: 0, skipped: 20 });
    expect((await testDb().repos.toArray()).every((row) => row.status === 'active')).toBe(true);
    expect(logger.entries().some((entry) => entry.level === 'warn')).toBe(true);
  });

  it('still marks repositories gone at half or less, or among 20 or fewer', async () => {
    await saveWithRows(range(1, 20));
    server.use(repoGraphHandler(repoGraph([])));

    expect(await successOf(refreshSavedRepos(deps()))).toMatchObject({ gone: 20 });
  });
});
