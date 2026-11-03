// T7.24, FR-19: the panel of a repository page saves that repository in the extension, or ends
// its saved state; a request for another repository than the page is refused.
import { describe, expect, it } from 'vitest';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testGraphQLClient } from '../../../tests/support/github-client';
import {
  FOREIGN_SENDER,
  appRouter,
  ask,
  githubSender,
  seedRepos,
} from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createSavedHandlers } from './saved-handlers';
import { createSavedStore } from './saved-store';

const getDb = setupTestDb();
const SAVED_7 = 'example-org/saved-7';

function router(db: RepoOrganizerDb, graphql: GraphQLClient | null = testGraphQLClient()) {
  const { meta, newId } = testStoreDeps(db, 'saved');
  return appRouter(
    createSavedHandlers({
      db,
      storeDeps: { meta, newId },
      graphql: () => Promise.resolve(graphql),
    }),
  );
}

describe('saved/add', () => {
  it('saves the repository of the page after GitHub confirms it', async () => {
    const db = getDb();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));

    expect(
      await ask(router(db), githubSender(`/${SAVED_7}`), 'saved/add', { fullName: SAVED_7 }),
    ).toEqual({
      success: true,
      data: { status: 'saved', repoId: 7 },
    });
    expect(await createSavedStore(db).get(7)).toMatchObject({ fullName: SAVED_7 });
    expect((await db.repos.get(7))?.status).toBe('active');
  });

  it('reports a repository already in the library without asking GitHub', async () => {
    const db = getDb();
    await seedRepos(db);

    expect(
      await ask(router(db, null), githubSender('/example-org/toolkit'), 'saved/add', {
        fullName: 'Example-Org/Toolkit',
      }),
    ).toEqual({ success: true, data: { status: 'exists', repoId: 10 } });
  });

  it('asks for a token when none is stored', async () => {
    expect(
      await ask(router(getDb(), null), githubSender(`/${SAVED_7}`), 'saved/add', {
        fullName: SAVED_7,
      }),
    ).toEqual({ success: false, error: 'errors.saved.noToken' });
  });

  it.each([
    [
      'another repository than the page',
      githubSender('/example-org/toolkit'),
      'errors.inject.otherPage',
    ],
    ['a foreign sender', FOREIGN_SENDER, 'errors.messaging.forbidden'],
  ])('refuses %s', async (_label, sender, error) => {
    const db = getDb();

    expect(await ask(router(db), sender, 'saved/add', { fullName: SAVED_7 })).toEqual({
      success: false,
      error,
    });
    expect(await db.savedRepos.count()).toBe(0);
  });
});

describe('saved/remove', () => {
  it('ends the saved state of the repository of the page', async () => {
    const db = getDb();
    await createSavedStore(db, testStoreDeps(db)).save({
      repoId: 7,
      nodeId: null,
      fullName: SAVED_7,
    });

    expect(
      await ask(router(db), githubSender(`/${SAVED_7}`), 'saved/remove', { fullName: SAVED_7 }),
    ).toEqual({ success: true, data: { removed: true } });
    expect(await createSavedStore(db).get(7)).toBeNull();
  });

  it('answers false for a repository that is not saved, and refuses another page', async () => {
    const db = getDb();
    await createSavedStore(db, testStoreDeps(db)).save({
      repoId: 7,
      nodeId: null,
      fullName: SAVED_7,
    });

    expect(
      await ask(router(db), githubSender('/example-org/none'), 'saved/remove', {
        fullName: 'example-org/none',
      }),
    ).toEqual({ success: true, data: { removed: false } });
    expect(
      await ask(router(db), githubSender('/example-org/none'), 'saved/remove', {
        fullName: SAVED_7,
      }),
    ).toEqual({ success: false, error: 'errors.inject.otherPage' });
    expect(await createSavedStore(db).get(7)).not.toBeNull();
  });
});
