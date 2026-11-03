import { HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { refreshedFields, repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import {
  answerFromGraph,
  graphqlHandler,
  graphqlJson,
  graphqlLog,
  repoGraphHandler,
} from '../../../tests/msw/handlers/github-graphql';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { SYNC_NOW, SYNC_NOW_ISO, setupTestDb } from '../../../tests/support/corpus-sync';
import { failureOf } from '../../../tests/support/export-import';
import { TEST_TOKEN, successOf } from '../../../tests/support/github-client';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createGraphQLClient } from '@/features/github-api/graphql-client';
import { createNoteStore } from '@/features/notes/note-store';
import type { Repo } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { fixedClock } from '@/shared/time/clock';
import { createSavedStore } from './saved-store';
import { SAVED_REFRESH_BATCH, refreshSavedRepos, type SavedRefreshDeps } from './saved-refresh';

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

async function saveRepos(ids: readonly number[], withNodeIds = true): Promise<void> {
  const saved = createSavedStore(testDb(), testStoreDeps(testDb()));
  for (const id of ids) {
    const nodeId = withNodeIds ? `R_example_${String(id)}` : null;
    await saved.save({ repoId: id, nodeId, fullName: `example-org/saved-${String(id)}` });
  }
}

/** The `repos` row of a saved repository as a refresh writes it. */
function savedRow(id: number, overrides: Partial<Repo> = {}): Repo {
  return {
    ...refreshedFields(id),
    starredAt: null,
    sources: { starred: false, owned: false },
    seen: { starredRunId: null, ownedRunId: null },
    status: 'active',
    goneAt: null,
    ...overrides,
  };
}

describe('saved-refresh: batches (T3.24)', () => {
  it('refreshes 250 saved repositories in 3 requests of at most 100 ids', async () => {
    const ids = range(1, 250);
    await saveRepos(ids);
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph(ids.map((id) => repoNodeJson(id))), log.onRequest));

    const result = await successOf(refreshSavedRepos(deps()));

    const sizes = log.bodies().map((body) => (body.variables.ids as readonly unknown[]).length);
    expect(SAVED_REFRESH_BATCH).toBe(100);
    expect(sizes).toEqual([100, 100, 50]);
    expect(result).toEqual({
      targets: 250,
      requests: 3,
      refreshed: 250,
      gone: 0,
      skipped: 0,
      cost: 3,
    });
    expect(await testDb().repos.get(7)).toEqual(savedRow(7));
  });

  it('sends no request when nothing is saved', async () => {
    expect(await successOf(refreshSavedRepos(deps()))).toEqual({
      targets: 0,
      requests: 0,
      refreshed: 0,
      gone: 0,
      skipped: 0,
      cost: null,
    });
  });

  it('skips saved repositories that are starred or owned: the REST sync refreshes them', async () => {
    await saveRepos([1, 2]);
    await testDb().repos.bulkPut([
      storedRepo(1, { sources: { starred: true, owned: false } }),
      storedRepo(2, { sources: { starred: false, owned: true }, starredAt: null }),
    ]);

    expect(await successOf(refreshSavedRepos(deps()))).toMatchObject({ targets: 0, requests: 0 });
  });
});

describe('saved-refresh: gone and back', () => {
  it('marks only a repository GitHub answers with null as gone, and keeps its user data', async () => {
    await saveRepos([1, 2, 3]);
    await testDb().repos.bulkPut([savedRow(1), savedRow(2), savedRow(3)]);
    await createNoteStore(testDb(), testStoreDeps(testDb(), 'note')).save(2, 'keep me');
    server.use(repoGraphHandler(repoGraph([repoNodeJson(1), repoNodeJson(3)])));

    const result = await successOf(refreshSavedRepos(deps()));

    expect(result).toMatchObject({ refreshed: 2, gone: 1, skipped: 0 });
    expect(await testDb().repos.get(2)).toEqual(
      savedRow(2, { status: 'gone', goneAt: SYNC_NOW_ISO }),
    );
    expect(await testDb().repos.get(1)).toEqual(savedRow(1));
    expect(await createSavedStore(testDb()).get(2)).toMatchObject({ repoId: 2, deletedAt: null });
    expect((await testDb().notes.get(2))?.body).toBe('keep me');
  });

  it('keeps the first goneAt of a repository that is still gone', async () => {
    await saveRepos([2]);
    await testDb().repos.put(savedRow(2, { status: 'gone', goneAt: '2026-10-01T00:00:00.000Z' }));
    server.use(repoGraphHandler(repoGraph([])));

    await successOf(refreshSavedRepos(deps()));

    expect(await testDb().repos.get(2)).toMatchObject({ goneAt: '2026-10-01T00:00:00.000Z' });
  });

  it('brings a gone saved repository back when GitHub has it again (T3.25)', async () => {
    await saveRepos([4]);
    await testDb().repos.put(savedRow(4, { status: 'gone', goneAt: '2026-10-01T00:00:00.000Z' }));
    server.use(repoGraphHandler(repoGraph([repoNodeJson(4)])));

    await successOf(refreshSavedRepos(deps()));

    expect(await testDb().repos.get(4)).toEqual(savedRow(4));
  });

  it('keeps the star date and sync marks of the row while it updates the metadata', async () => {
    await saveRepos([4]);
    const old = savedRow(4, {
      description: 'old text',
      fullName: 'example-org/old-name',
      seen: { starredRunId: 'run-1', ownedRunId: null },
    });
    await testDb().repos.put(old);
    server.use(repoGraphHandler(repoGraph([repoNodeJson(4)])));

    await successOf(refreshSavedRepos(deps()));

    expect(await testDb().repos.get(4)).toEqual(savedRow(4, { seen: old.seen }));
  });

  it('writes nothing for a missing repository that has no row yet', async () => {
    await saveRepos([9]);
    server.use(repoGraphHandler(repoGraph([])));

    expect(await successOf(refreshSavedRepos(deps()))).toMatchObject({ gone: 1 });
    expect(await testDb().repos.count()).toBe(0);
  });
});

describe('saved-refresh: without node ids (Gate G6 interim default)', () => {
  it('looks repositories without a node id up by full name, with aliases', async () => {
    await saveRepos([5, 6], false);
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(5), repoNodeJson(6)]), log.onRequest));

    expect(await successOf(refreshSavedRepos(deps()))).toMatchObject({ refreshed: 2, requests: 1 });
    expect(log.bodies()[0]?.variables).toMatchObject({ o0: 'example-org', n1: 'saved-6' });
    expect(await testDb().repos.get(5)).toEqual(savedRow(5));
  });

  it('prefers the node id and the name of the corpus row over the saved record', async () => {
    await saveRepos([7], false);
    await testDb().repos.put(savedRow(7, { status: 'gone', goneAt: '2026-10-01T00:00:00.000Z' }));
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)]), log.onRequest));

    await successOf(refreshSavedRepos(deps()));

    expect(log.bodies()[0]?.variables).toEqual({ ids: ['R_example_7'] });
  });
});

describe('saved-refresh: nothing changes on failure', () => {
  const failures = [
    () => HttpResponse.error(),
    () =>
      HttpResponse.json(
        { message: 'API rate limit exceeded' },
        {
          status: 403,
          headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' },
        },
      ),
    () => graphqlJson({ data: null, errors: [{ type: 'INTERNAL', message: 'x' }] }),
    () => graphqlJson({ data: { nodes: [] }, errors: [{ type: 'SERVICE_UNAVAILABLE' }] }),
  ];

  it('writes nothing when a later request fails with a network error, a rate limit or errors', async () => {
    const ids = range(1, 150);
    await saveRepos(ids);
    await testDb().repos.bulkPut([savedRow(1, { description: 'before' })]);
    const before = await testDb().repos.toArray();
    const graph = repoGraph(ids.map((id) => repoNodeJson(id)));

    for (const failure of failures) {
      let calls = 0;
      server.use(
        graphqlHandler((body) => {
          calls += 1;
          return calls === 1 ? answerFromGraph(graph, body) : failure();
        }),
      );

      expect((await refreshSavedRepos(deps())).success).toBe(false);
      expect(await testDb().repos.toArray()).toEqual(before);
    }
  });

  it('reports a database failure as a storage error', async () => {
    vi.spyOn(testDb(), 'transaction').mockRejectedValue(new Error('disk'));

    expect(await failureOf(refreshSavedRepos(deps()))).toEqual({
      code: 'storage',
      messageKey: 'errors.sync.storage',
    });
  });

  it('returns the typed error of the client', async () => {
    await saveRepos([1]);
    server.use(graphqlHandler(() => graphqlJson({ data: null, errors: [{ type: 'INTERNAL' }] })));

    expect(await failureOf(refreshSavedRepos(deps()))).toMatchObject({ code: 'graphql' });
  });
});

describe('saved-refresh: answers that are skipped', () => {
  it('skips a node of another repository or of an unexpected shape', async () => {
    await saveRepos([8, 9]);
    await testDb().repos.bulkPut([savedRow(8), savedRow(9)]);
    const before = await testDb().repos.toArray();
    const nodes = [repoNodeJson(999, { id: 'R_example_8' }), repoNodeJson(9, { isFork: 'no' })];
    server.use(repoGraphHandler(repoGraph(nodes)));

    expect(await successOf(refreshSavedRepos(deps()))).toMatchObject({ refreshed: 0, skipped: 2 });
    expect(await testDb().repos.toArray()).toEqual(before);
  });

  it('does not write a repository that was unsaved while the request ran', async () => {
    await saveRepos([1, 2]);
    const graph = repoGraph([repoNodeJson(1), repoNodeJson(2)]);
    server.use(
      graphqlHandler(async (body) => {
        await createSavedStore(testDb(), testStoreDeps(testDb(), 'other')).remove(1);
        return answerFromGraph(graph, body);
      }),
    );

    expect(await successOf(refreshSavedRepos(deps()))).toMatchObject({ refreshed: 1, skipped: 1 });
    expect(await testDb().repos.get(1)).toBeUndefined();
  });
});
