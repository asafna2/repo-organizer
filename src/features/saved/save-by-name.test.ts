// T3.26: saving a repository by its name needs the database and the saved store only, so the
// background's saved/add handler (T7.24, saved-handlers.ts) builds no other store of the dashboard.
import { describe, expect, it } from 'vitest';
import { ok } from '@/shared/result';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testGraphQLClient } from '../../../tests/support/github-client';
import { testStoreDeps } from '../../../tests/support/user-data';
import { saveRepoByName } from './save-by-name';
import { createSavedStore } from './saved-store';

const getDb = setupTestDb();

describe('saveRepoByName', () => {
  it('saves with only the database and the saved store', async () => {
    const db = getDb();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const stores = { db, saved: createSavedStore(db, testStoreDeps(db)) };

    const saved = await saveRepoByName(
      { stores, graphql: () => Promise.resolve(testGraphQLClient()) },
      'example-org/saved-7',
    );

    expect(saved).toEqual(ok({ kind: 'saved', repoId: 7, fullName: 'example-org/saved-7' }));
    expect(await stores.saved.get(7)).toMatchObject({ fullName: 'example-org/saved-7' });
  });
});
