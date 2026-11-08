import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { loadGitHubListFixture } from '../../../tests/fixtures/github-api';
import { starredHandler, TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  answer,
  failureOf,
  sequence,
  successOf,
  testClient as client,
} from '../../../tests/support/github-client';
import { createLogger } from '@/shared/logger';
import { GitHubAuthError, GitHubValidationError } from './errors';
import { STARRED_FIRST_PAGE, STAR_JSON, fetchStarredPage, isRepoStarred } from './starred-api';

const starred = loadGitHubListFixture('starred-page');

describe('fetchStarredPage', () => {
  it('requests the newest stars first, 100 per page, with the star+json media type', async () => {
    const seen = vi.fn<(request: Request) => void>();
    server.use(starredHandler(starred, { onRequest: seen }));

    await successOf(fetchStarredPage(client()));

    const request = seen.mock.calls[0]?.[0];
    const params = new URL(request?.url ?? TEST_API).searchParams;
    expect(STARRED_FIRST_PAGE).toBe('/user/starred?sort=created&direction=desc&per_page=100');
    expect(params.get('sort')).toBe('created');
    expect(params.get('direction')).toBe('desc');
    expect(params.get('per_page')).toBe('100');
    expect(request?.headers.get('accept')).toBe(STAR_JSON);
    expect(STAR_JSON).toBe('application/vnd.github.star+json');
  });

  it('returns each starred_at with the repository fields, and the next page to follow', async () => {
    server.use(starredHandler(starred, { perPage: 2 }));

    const first = await successOf(fetchStarredPage(client()));
    const second = await successOf(fetchStarredPage(client(), first.nextUrl ?? ''));

    expect(first.items.map((item) => [item.starredAt, item.repo.fullName])).toEqual([
      ['2026-10-30T12:00:00Z', 'example-user/example-repo'],
      ['2026-10-29T07:45:10Z', 'example-org/toolkit'],
    ]);
    expect(first.items[0]?.repo).toMatchObject({ id: 1001, stargazersCount: 42, isFork: false });
    expect(first.nextUrl).toContain('page=2');
    expect(second.items.map((item) => item.repo.id)).toEqual([1003]);
    expect(second.nextUrl).toBeNull();
    expect(second.rateLimit.remaining).toBe(4999);
  });

  it('skips an invalid item, reports it without its values and keeps the page', async () => {
    const log = createLogger({ dev: false });
    server.use(starredHandler(loadGitHubListFixture('starred-page-malformed')));

    const page = await successOf(fetchStarredPage(client(), STARRED_FIRST_PAGE, { logger: log }));

    expect(page.items.map((item) => item.repo.id)).toEqual([2001]);
    expect(page.invalid).toEqual([
      { index: 1, paths: ['repo.id'] },
      { index: 2, paths: ['starred_at'] },
    ]);
    expect(log.entries()).toHaveLength(1);
    expect(log.entries()[0]).toMatchObject({
      level: 'warn',
      context: { source: 'starred', count: 2 },
    });
    expect(JSON.stringify(log.entries())).not.toContain('secret-project-name');
  });

  it('logs nothing for a clean page', async () => {
    const log = createLogger({ dev: false });
    server.use(starredHandler(starred));

    await successOf(fetchStarredPage(client(), STARRED_FIRST_PAGE, { logger: log }));

    expect(log.entries()).toEqual([]);
  });

  it('passes typed errors through, such as an invalid token', async () => {
    sequence('/user/starred', [() => answer(401, { message: 'Bad credentials' })]);

    expect(await failureOf(fetchStarredPage(client()))).toBeInstanceOf(GitHubAuthError);
  });

  it('rejects a page that is not a list', async () => {
    sequence('/user/starred', [() => answer(200, { message: 'not a list' })]);

    expect(await failureOf(fetchStarredPage(client()))).toBeInstanceOf(GitHubValidationError);
  });
});

describe('isRepoStarred', () => {
  it('reads 204 as starred and 404 as not starred', async () => {
    server.use(
      http.get(
        `${TEST_API}/user/starred/example-org/toolkit`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get(`${TEST_API}/user/starred/example-org/gone`, () =>
        answer(404, { message: 'Not Found' }),
      ),
    );

    expect(await successOf(isRepoStarred(client(), 'example-org/toolkit'))).toBe(true);
    expect(await successOf(isRepoStarred(client(), 'example-org/gone'))).toBe(false);
  });

  it('encodes the owner and the name into the path', async () => {
    const seen = vi.fn<(request: Request) => void>();
    server.use(
      http.get(`${TEST_API}/user/starred/:owner/:name`, ({ request }) => {
        seen(request);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await successOf(isRepoStarred(client(), 'example-org/dots.and_under-scores'));

    expect(new URL(seen.mock.calls[0]?.[0].url ?? TEST_API).pathname).toBe(
      '/user/starred/example-org/dots.and_under-scores',
    );
  });

  it.each(['no-slash', 'too/many/parts', ' /blank', 'example-org/'])(
    'rejects the full name %j without a request',
    async (fullName) => {
      expect(await failureOf(isRepoStarred(client(), fullName))).toBeInstanceOf(
        GitHubValidationError,
      );
    },
  );
});
