// T7.21 (FR-19, A40): the repositories of an owner page come from the API, never from the DOM.
// `GET /users/{owner}` gives the type; an organization lists `GET /orgs/{org}/repos`, a user
// `GET /users/{user}/repos`, 100 per page with Link pagination, and every item passes Zod. A
// login that GitHub would not accept is refused before any request.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson } from '../../../tests/fixtures/corpus';
import { TEST_API, linkHeaders } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { manualClock } from '@/shared/time/clock';
import { failureOf, successOf, testClient } from '../../../tests/support/github-client';
import { GitHubHttpError, GitHubValidationError } from './errors';
import {
  collectOwnerRepos,
  createOwnerTypeCache,
  listOwnerRepos,
  ownerReposPath,
} from './owner-repos-api';

function serveOwner(login: string, type: 'User' | 'Organization', total: number) {
  let lists: readonly string[] = [];
  const repos = Array.from({ length: total }, (_, index) =>
    restRepoJson(index + 1, {
      name: `repo-${String(index + 1)}`,
      full_name: `${login}/repo-${String(index + 1)}`,
      owner: { login, id: 7, type },
      html_url: `https://github.com/${login}/repo-${String(index + 1)}`,
      fork: index % 10 === 0,
    }),
  );
  const list = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    lists = [...lists, `${url.pathname}${url.search}`];
    const page = Number(url.searchParams.get('page') ?? '1');
    const lastPage = Math.max(1, Math.ceil(total / 100));
    return HttpResponse.json(repos.slice((page - 1) * 100, page * 100), {
      headers: linkHeaders(url, page, lastPage),
    });
  };
  server.use(
    http.get(`${TEST_API}/users/${login}`, () =>
      HttpResponse.json({ login, id: 7, type, name: 'Example', email: null }),
    ),
    http.get(`${TEST_API}/orgs/${login}/repos`, list),
    http.get(`${TEST_API}/users/${login}/repos`, list),
  );
  return () => lists;
}

describe('ownerReposPath', () => {
  it('lists the public repositories of an organization, or the own repositories of a user', () => {
    expect(ownerReposPath({ login: 'example-org', type: 'Organization' }, 2)).toBe(
      '/orgs/example-org/repos?type=public&sort=full_name&direction=asc&per_page=100&page=2',
    );
    expect(ownerReposPath({ login: 'example-user', type: 'User' }, 1)).toBe(
      '/users/example-user/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=1',
    );
  });
});

describe('listOwnerRepos', () => {
  it('lists an organization by its type, 250 repositories in 3 list requests', async () => {
    const lists = serveOwner('example-org', 'Organization', 250);
    const client = testClient();

    const pages = [
      await successOf(listOwnerRepos(client, 'example-org', 1)),
      await successOf(listOwnerRepos(client, 'example-org', 2)),
      await successOf(listOwnerRepos(client, 'example-org', 3)),
    ];

    expect(pages.map((page) => [page.items.length, page.hasNext])).toEqual([
      [100, true],
      [100, true],
      [50, false],
    ]);
    expect(pages[0]?.owner).toEqual({ login: 'example-org', type: 'Organization' });
    expect(lists()).toHaveLength(3);
    expect(lists().every((path) => path.startsWith('/orgs/example-org/repos?'))).toBe(true);
    expect(pages[0]?.items[0]).toMatchObject({
      id: 1,
      fullName: 'example-org/repo-1',
      isFork: true,
    });
  });

  it('lists a user through the users endpoint', async () => {
    const lists = serveOwner('example-user', 'User', 3);

    const page = await successOf(listOwnerRepos(testClient(), 'example-user', 1));

    expect(page.items).toHaveLength(3);
    expect(page.hasNext).toBe(false);
    expect(lists()).toEqual([
      '/users/example-user/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=1',
    ]);
  });

  it('skips an item that fails validation and counts it', async () => {
    server.use(
      http.get(`${TEST_API}/users/example-org`, () =>
        HttpResponse.json({ login: 'example-org', id: 7, type: 'Organization' }),
      ),
      http.get(`${TEST_API}/orgs/example-org/repos`, () =>
        HttpResponse.json([
          restRepoJson(1, { full_name: 'example-org/one', owner: { login: 'example-org' } }),
          { id: 2, full_name: 42 },
        ]),
      ),
    );

    const page = await successOf(listOwnerRepos(testClient(), 'example-org', 1));

    expect(page.items.map((item) => item.id)).toEqual([1]);
    expect(page.invalid).toBe(1);
  });

  it('keeps only the repositories of that owner', async () => {
    server.use(
      http.get(`${TEST_API}/users/example-org`, () =>
        HttpResponse.json({ login: 'example-org', id: 7, type: 'Organization' }),
      ),
      http.get(`${TEST_API}/orgs/example-org/repos`, () =>
        HttpResponse.json([
          restRepoJson(1, { full_name: 'example-org/one', owner: { login: 'Example-Org' } }),
          restRepoJson(2, { full_name: 'someone-else/two', owner: { login: 'someone-else' } }),
        ]),
      ),
    );

    const page = await successOf(listOwnerRepos(testClient(), 'example-org', 1));

    expect(page.items.map((item) => item.id)).toEqual([1]);
  });

  it.each(['-bad', 'a/b', '../user', 'x'.repeat(40), 'a b'])(
    'refuses the login %j before any request',
    async (login) => {
      const error = await failureOf(listOwnerRepos(testClient(), login, 1));

      expect(error).toBeInstanceOf(GitHubValidationError);
    },
  );

  it('refuses an owner of an unknown type, and passes a 404 on', async () => {
    server.use(
      http.get(`${TEST_API}/users/example-bot`, () =>
        HttpResponse.json({ login: 'example-bot', id: 9, type: 'Bot' }),
      ),
      http.get(`${TEST_API}/users/nobody-here`, () =>
        HttpResponse.json({ message: 'Not Found' }, { status: 404 }),
      ),
    );

    expect(await failureOf(listOwnerRepos(testClient(), 'example-bot', 1))).toBeInstanceOf(
      GitHubValidationError,
    );
    const missing = await failureOf(listOwnerRepos(testClient(), 'nobody-here', 1));
    expect(missing).toBeInstanceOf(GitHubHttpError);
    expect((missing as GitHubHttpError).status).toBe(404);
  });

  it('refuses a page outside 1 to 50 before any request', async () => {
    expect(await failureOf(listOwnerRepos(testClient(), 'example-org', 0))).toBeInstanceOf(
      GitHubValidationError,
    );
    expect(await failureOf(listOwnerRepos(testClient(), 'example-org', 51))).toBeInstanceOf(
      GitHubValidationError,
    );
  });
});

// Security review L6: the second request is built from a login that passed GitHub's rule and
// names the asked owner; M3: the owner type is asked once per login while the cache holds it, so
// a page of the picker costs one request, not two.
describe('the owner of a listing', () => {
  function serveOrgAs(answered: string) {
    let owners = 0;
    let listed: readonly string[] = [];
    server.use(
      http.get(`${TEST_API}/users/:login`, ({ params }) => {
        owners += 1;
        return HttpResponse.json({ login: answered, id: 7, type: 'Organization', from: params });
      }),
      http.get(`${TEST_API}/orgs/:org/repos`, ({ params }) => {
        listed = [...listed, String(params.org)];
        return HttpResponse.json([]);
      }),
    );
    return { owners: () => owners, listed: () => listed };
  }

  it.each(['someone-else', 'example-org/../x', '-example-org'])(
    'refuses an owner that GitHub names %j, before any list request',
    async (answered) => {
      const served = serveOrgAs(answered);

      expect(await failureOf(listOwnerRepos(testClient(), 'example-org', 1))).toBeInstanceOf(
        GitHubValidationError,
      );
      expect(served.listed()).toEqual([]);
    },
  );

  it('lists by GitHub spelling of the same login', async () => {
    const served = serveOrgAs('Example-Org');

    const page = await successOf(listOwnerRepos(testClient(), 'example-org', 1));

    expect(page.owner).toEqual({ login: 'Example-Org', type: 'Organization' });
    expect(served.listed()).toEqual(['Example-Org']);
  });

  it('asks the type of an owner once while the cache holds it, and again after an hour', async () => {
    const served = serveOrgAs('example-org');
    const clock = manualClock(Date.parse('2026-11-03T10:00:00Z'));
    const cache = createOwnerTypeCache({ clock });
    const client = testClient();

    await successOf(listOwnerRepos(client, 'example-org', 1, cache));
    await successOf(listOwnerRepos(client, 'Example-Org', 2, cache));
    expect(served.owners()).toBe(1);

    clock.advance(60 * 60_000 + 1);
    await successOf(listOwnerRepos(client, 'example-org', 1, cache));
    expect(served.owners()).toBe(2);
    expect(served.listed()).toHaveLength(3);
  });

  it('keeps at most the newest owners it is given room for', () => {
    const cache = createOwnerTypeCache({ max: 2 });
    cache.put({ login: 'one', type: 'User' });
    cache.put({ login: 'two', type: 'User' });
    cache.put({ login: 'three', type: 'Organization' });

    expect(cache.get('ONE')).toBeUndefined();
    expect(cache.get('Two')).toEqual({ login: 'two', type: 'User' });
    expect(cache.get('three')).toEqual({ login: 'three', type: 'Organization' });
  });
});

// T7.23: an import checks the chosen repositories against the owner's own listing, so the page
// never names what gets starred or saved; the owner type is asked once for all the pages.
describe('collectOwnerRepos', () => {
  it('pages until every asked repository is found, asking the owner type once', async () => {
    const lists = serveOwner('example-org', 'Organization', 250);
    let owners = 0;
    server.use(
      http.get(`${TEST_API}/users/example-org`, () => {
        owners += 1;
        return HttpResponse.json({ login: 'example-org', id: 7, type: 'Organization' });
      }),
    );

    const found = await successOf(
      collectOwnerRepos(testClient(), 'example-org', new Set([3, 150])),
    );

    expect(found.owner).toEqual({ login: 'example-org', type: 'Organization' });
    expect([...found.repos.keys()].toSorted((a, b) => a - b)).toEqual([3, 150]);
    expect(found.repos.get(150)).toMatchObject({ fullName: 'example-org/repo-150' });
    expect(lists()).toHaveLength(2);
    expect(owners).toBe(1);
  });

  it('reads to the end of the listing for a repository the owner does not list', async () => {
    const lists = serveOwner('example-user', 'User', 120);

    const found = await successOf(
      collectOwnerRepos(testClient(), 'example-user', new Set([5, 999])),
    );

    expect([...found.repos.keys()]).toEqual([5]);
    expect(lists()).toEqual([
      '/users/example-user/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=1',
      '/users/example-user/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=2',
    ]);
  });

  it('refuses an invalid login before any request, and passes a failed page on', async () => {
    server.use(
      http.get(`${TEST_API}/users/example-org`, () =>
        HttpResponse.json({ login: 'example-org', id: 7, type: 'Organization' }),
      ),
      http.get(`${TEST_API}/orgs/example-org/repos`, () =>
        HttpResponse.json({ message: 'Server Error' }, { status: 500 }),
      ),
    );

    expect(await failureOf(collectOwnerRepos(testClient(), '../x', new Set([1])))).toBeInstanceOf(
      GitHubValidationError,
    );
    expect(
      await failureOf(collectOwnerRepos(testClient(), 'example-org', new Set([1]))),
    ).toBeInstanceOf(GitHubHttpError);
  });
});
