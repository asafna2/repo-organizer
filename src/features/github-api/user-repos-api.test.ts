import { describe, expect, it, vi } from 'vitest';
import { loadGitHubListFixture } from '../../../tests/fixtures/github-api';
import { TEST_API, userReposHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  answer,
  failureOf,
  sequence,
  successOf,
  testClient as client,
} from '../../../tests/support/github-client';
import { GitHubHttpError } from './errors';
import { USER_REPOS_FIRST_PAGE, fetchUserReposPage, userReposPath } from './user-repos-api';

const owned = loadGitHubListFixture('user-repos-page');

function paramsOf(request: Request | undefined): URLSearchParams {
  return new URL(request?.url ?? TEST_API).searchParams;
}

describe('userReposPath', () => {
  it('asks for owned repositories of every visibility, oldest first, 100 per page', () => {
    // A push does not move a repository in this order, so a walk never misses one (review M1).
    expect(USER_REPOS_FIRST_PAGE).toBe(
      '/user/repos?affiliation=owner&visibility=all&sort=created&direction=asc&per_page=100',
    );
  });

  it('never adds type, which GitHub rejects next to affiliation or visibility (GNF Q6)', () => {
    for (const path of [userReposPath(), userReposPath({ visibility: 'private', perPage: 1 })]) {
      const params = new URLSearchParams(path.split('?')[1]);

      expect(params.has('type')).toBe(false);
      expect(params.get('affiliation')).toBe('owner');
    }
  });

  it('sends no since parameter (Gate G6 interim default: full reconcile every run)', () => {
    expect(userReposPath()).not.toContain('since');
  });

  it('keeps per_page within 1 to 100', () => {
    expect(userReposPath({ perPage: 0 })).toContain('per_page=1');
    expect(userReposPath({ perPage: 500 })).toContain('per_page=100');
    expect(userReposPath({ perPage: 7.9 })).toContain('per_page=7');
  });
});

describe('fetchUserReposPage', () => {
  it('sends the owned-repositories query, which the mock answers with 422 if type is added', async () => {
    const seen = vi.fn<(request: Request) => void>();
    server.use(userReposHandler(owned, { onRequest: seen }));

    const page = await successOf(fetchUserReposPage(client()));

    const params = paramsOf(seen.mock.calls[0]?.[0]);
    expect(params.get('affiliation')).toBe('owner');
    expect(params.get('visibility')).toBe('all');
    expect(params.has('type')).toBe(false);
    expect(page.items).toHaveLength(3);
  });

  it('returns private repositories, forks and archived ones as repository fields', async () => {
    server.use(userReposHandler(owned));

    const page = await successOf(fetchUserReposPage(client()));

    expect(
      page.items.map((repo) => [repo.fullName, repo.isPrivate, repo.isFork, repo.isArchived]),
    ).toEqual([
      ['example-user/private-notes', true, false, false],
      ['example-user/example-repo-fork', false, true, false],
      ['example-user/old-archive', false, false, true],
    ]);
    expect(page.items[2]).toMatchObject({ nodeId: null, topics: [] });
  });

  it('follows the next page from the Link header', async () => {
    server.use(userReposHandler(owned, { perPage: 2 }));

    const first = await successOf(fetchUserReposPage(client()));
    const second = await successOf(fetchUserReposPage(client(), first.nextUrl ?? ''));

    expect(first.items.map((repo) => repo.id)).toEqual([3001, 3002]);
    expect(second.items.map((repo) => repo.id)).toEqual([3003]);
    expect(second.nextUrl).toBeNull();
  });

  it('passes typed errors through, such as a missing permission', async () => {
    sequence('/user/repos', [() => answer(403, { message: 'Resource not accessible' })]);

    const error = await failureOf(fetchUserReposPage(client()));

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(error).toMatchObject({ status: 403 });
  });
});
