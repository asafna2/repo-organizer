// Round 3, D56 (the user's item 16; it reverses L-3 on the user's request): the bar of another
// user's or organization's page says "In your library: N of M". N is how many public repositories
// of that owner are in the library (starred, owned or saved in the extension, gone ones left out);
// M is the owner's public repository count from GET /users/{login}, asked at most once an hour
// for an owner. Without a token, or when GitHub fails, M is unknown and N still shows. It serves
// only the owner page of that login.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { GitHubClient } from '@/features/github-api/http-client';
import { createSavedStore } from '@/features/saved/saved-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { DASHBOARD_SENDER, appRouter, ask, githubSender } from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createOwnerHandlers } from './owner-handlers';

const getDb = setupTestDb();
const ORG_PAGE = githubSender('/orgs/example-org/repositories');

function router(db: RepoOrganizerDb, client: GitHubClient | null = testClient()) {
  return appRouter(
    createOwnerHandlers({
      db,
      rest: () => Promise.resolve(client),
      viewerLogin: () => Promise.resolve('example-user'),
    }),
  );
}

function serveProfile(publicRepos: number, status = 200) {
  let asked = 0;
  server.use(
    http.get(`${TEST_API}/users/example-org`, () => {
      asked += 1;
      return status === 200
        ? HttpResponse.json({
            login: 'example-org',
            id: 7,
            type: 'Organization',
            public_repos: publicRepos,
          })
        : HttpResponse.json({ message: 'Server Error' }, { status });
    }),
  );
  return () => asked;
}

function orgRepo(id: number, overrides: Parameters<typeof storedRepo>[1] = {}) {
  return storedRepo(id, {
    fullName: `example-org/repo-${String(id)}`,
    ownerLogin: 'example-org',
    htmlUrl: `https://github.com/example-org/repo-${String(id)}`,
    ...overrides,
  });
}

async function seedOwner(db: RepoOrganizerDb): Promise<void> {
  await db.repos.bulkPut([
    orgRepo(1),
    orgRepo(2, { sources: { starred: false, owned: true }, starredAt: null }),
    orgRepo(3, { status: 'gone', goneAt: '2026-11-01T00:00:00.000Z' }),
    orgRepo(4, { isPrivate: true }),
    orgRepo(5, { sources: { starred: false, owned: false }, starredAt: null }),
    storedRepo(6, { fullName: 'example-orgs/repo-6', ownerLogin: 'example-orgs' }),
  ]);
  const saved = createSavedStore(db, testStoreDeps(db, 's'));
  await saved.save({ repoId: 5, nodeId: null, fullName: 'example-org/repo-5' });
  await saved.save({ repoId: 7, nodeId: null, fullName: 'Example-Org/kept' });
}

describe('owner/libraryCount', () => {
  it('counts the public library repos of the owner, and gives its public repo count', async () => {
    const db = getDb();
    await seedOwner(db);
    serveProfile(52);

    expect(await ask(router(db), ORG_PAGE, 'owner/libraryCount', { login: 'example-org' })).toEqual(
      { success: true, data: { inLibrary: 4, publicRepos: 52 } },
    );
  });

  it('asks GitHub once an hour for an owner, and still counts without a token or an answer', async () => {
    const db = getDb();
    await seedOwner(db);
    const asked = serveProfile(52);
    const routed = router(db);

    await ask(routed, ORG_PAGE, 'owner/libraryCount', { login: 'example-org' });
    await ask(routed, ORG_PAGE, 'owner/libraryCount', { login: 'Example-Org' });
    expect(asked()).toBe(1);

    expect(
      await ask(router(db, null), ORG_PAGE, 'owner/libraryCount', { login: 'example-org' }),
    ).toEqual({ success: true, data: { inLibrary: 4, publicRepos: null } });
    serveProfile(0, 500);
    expect(await ask(router(db), ORG_PAGE, 'owner/libraryCount', { login: 'example-org' })).toEqual(
      { success: true, data: { inLibrary: 4, publicRepos: null } },
    );
  });

  it('serves only the owner page of that login', async () => {
    const asked = serveProfile(52);
    const routed = router(getDb());

    expect(
      await ask(routed, githubSender('/orgs/example-team/repositories'), 'owner/libraryCount', {
        login: 'example-org',
      }),
    ).toEqual({ success: false, error: 'errors.inject.otherPage' });
    expect(
      await ask(routed, githubSender('/example-user'), 'owner/libraryCount', {
        login: 'example-user',
      }),
    ).toEqual({ success: false, error: 'errors.inject.otherPage' });
    expect(
      await ask(routed, DASHBOARD_SENDER, 'owner/libraryCount', { login: 'example-org' }),
    ).toMatchObject({ success: false });
    expect(asked()).toBe(0);
  });
});
