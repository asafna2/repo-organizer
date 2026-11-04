// T7.21 (FR-19): the picker of an owner page gets that owner's repositories from the API, page by
// page, only from the owner's own page (never the viewer's profile), with the rows already
// starred or saved marked, and only the fields the picker shows.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { GitHubClient } from '@/features/github-api/http-client';
import { createSavedStore } from '@/features/saved/saved-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { restRepoJson, storedRepo } from '../../../tests/fixtures/corpus';
import { TEST_API, linkHeaders } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import {
  DASHBOARD_SENDER,
  FOREIGN_SENDER,
  appRouter,
  ask,
  githubSender,
} from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createOwnerHandlers } from './owner-handlers';

const getDb = setupTestDb();
const ORG_PAGE = githubSender('/orgs/example-org/repositories');

function serveOrg(total: number) {
  const repos = Array.from({ length: total }, (_, index) =>
    restRepoJson(index + 1, {
      name: `repo-${String(index + 1)}`,
      full_name: `example-org/repo-${String(index + 1)}`,
      owner: { login: 'example-org', id: 7, type: 'Organization' },
      html_url: `https://github.com/example-org/repo-${String(index + 1)}`,
      archived: index === 2,
    }),
  );
  server.use(
    http.get(`${TEST_API}/users/example-org`, () =>
      HttpResponse.json({ login: 'example-org', id: 7, type: 'Organization' }),
    ),
    http.get(`${TEST_API}/orgs/example-org/repos`, ({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page'));
      return HttpResponse.json(repos.slice((page - 1) * 100, page * 100), {
        headers: linkHeaders(url, page, Math.ceil(total / 100)),
      });
    }),
  );
}

function router(db: RepoOrganizerDb, client: GitHubClient | null = testClient()) {
  return appRouter(
    createOwnerHandlers({
      db,
      rest: () => Promise.resolve(client),
      viewerLogin: () => Promise.resolve('example-user'),
    }),
  );
}

describe('owner/listRepos', () => {
  it('gives a page of rows with the starred and saved ones marked', async () => {
    const db = getDb();
    serveOrg(120);
    await db.repos.put(
      storedRepo(1, { fullName: 'example-org/repo-1', ownerLogin: 'example-org' }),
    );
    await createSavedStore(db, testStoreDeps(db)).save({
      repoId: 2,
      nodeId: null,
      fullName: 'example-org/repo-2',
    });

    const answer = await ask(router(db), DASHBOARD_SENDER, 'owner/listRepos', {
      login: 'example-org',
      page: 1,
    });

    expect(answer).toMatchObject({
      success: true,
      data: { ownerType: 'Organization', hasNext: true, skipped: 0 },
    });
    const rows = (answer as { data: { rows: readonly Record<string, unknown>[] } }).data.rows;
    expect(rows).toHaveLength(100);
    expect(rows.slice(0, 3)).toEqual([
      expect.objectContaining({ id: 1, name: 'repo-1', state: 'starred' }),
      expect.objectContaining({ id: 2, state: 'saved' }),
      expect.objectContaining({ id: 3, state: 'new', isArchived: true, isFork: false }),
    ]);
    expect(Object.keys(rows[0] ?? {}).toSorted()).toEqual([
      'description',
      'id',
      'isArchived',
      'isFork',
      'name',
      'state',
    ]);
  });

  // Security review L-5: the injected button only opens the dashboard, so no github.com page may
  // spend the token on an owner's list, not even the page of that owner.
  it.each([
    ['the page of that owner', ORG_PAGE, 'example-org'],
    ['the viewer own profile', githubSender('/example-user'), 'example-user'],
    ['the page of another owner', githubSender('/someone-else'), 'example-org'],
    ['a repository page', githubSender('/example-org/repo-1'), 'example-org'],
  ])('refuses a request from %s', async (_label, sender, login) => {
    expect(await ask(router(getDb()), sender, 'owner/listRepos', { login, page: 1 })).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
  });

  // T7.23 decision: the injected button only opens the dashboard; the picker lives there, so an
  // extension page lists any owner, and the owner-page check binds the content script alone.
  it('lists an owner for the dashboard, with no page to compare', async () => {
    serveOrg(3);

    expect(
      await ask(router(getDb()), DASHBOARD_SENDER, 'owner/listRepos', {
        login: 'example-org',
        page: 1,
      }),
    ).toMatchObject({
      success: true,
      data: { ownerType: 'Organization', hasNext: false, rows: [{ id: 1 }, { id: 2 }, { id: 3 }] },
    });
  });

  it('asks the owner type once for the pages of one owner (security review M3)', async () => {
    serveOrg(120);
    let owners = 0;
    server.use(
      http.get(`${TEST_API}/users/example-org`, () => {
        owners += 1;
        return HttpResponse.json({ login: 'example-org', id: 7, type: 'Organization' });
      }),
    );
    const routed = router(getDb());

    await ask(routed, DASHBOARD_SENDER, 'owner/listRepos', { login: 'example-org', page: 1 });
    await ask(routed, DASHBOARD_SENDER, 'owner/listRepos', { login: 'example-org', page: 2 });

    expect(owners).toBe(1);
  });

  it('refuses a foreign sender and an invalid login before any request', async () => {
    expect(
      await ask(router(getDb()), FOREIGN_SENDER, 'owner/listRepos', {
        login: 'example-org',
        page: 1,
      }),
    ).toEqual({ success: false, error: 'errors.messaging.forbidden' });
    expect(
      await ask(router(getDb()), DASHBOARD_SENDER, 'owner/listRepos', { login: '../x', page: 1 }),
    ).toEqual({ success: false, error: 'errors.messaging.invalid' });
  });

  it('asks for a token when none is stored, and names an unknown owner', async () => {
    server.use(
      http.get(`${TEST_API}/users/nobody-here`, () =>
        HttpResponse.json({ message: 'Not Found' }, { status: 404 }),
      ),
    );

    expect(
      await ask(router(getDb(), null), DASHBOARD_SENDER, 'owner/listRepos', {
        login: 'example-org',
        page: 1,
      }),
    ).toEqual({ success: false, error: 'errors.sync.noToken' });
    expect(
      await ask(router(getDb()), DASHBOARD_SENDER, 'owner/listRepos', {
        login: 'nobody-here',
        page: 1,
      }),
    ).toEqual({ success: false, error: 'errors.ownerImport.notFound' });
  });
});
