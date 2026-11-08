import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { pagedList, rateLimitHeaders, TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  TEST_TOKEN,
  answer,
  failureOf,
  noWait,
  sequence,
  testClient as client,
} from '../../../tests/support/github-client';
import { GitHubAuthError, GitHubSecondaryRateLimitError, GitHubValidationError } from './errors';
import { createGitHubClient } from './http-client';

const itemsSchema = z.array(z.object({ n: z.number() }));
const SECONDARY_TEXT = 'You have exceeded a secondary rate limit. Please wait a few minutes.';

describe('createGitHubClient: secondary rate limits', () => {
  it('waits for retry-after and retries once the limit clears', async () => {
    const calls = sequence('/items', [
      () => answer(403, { message: SECONDARY_TEXT }, { 'retry-after': '3', ...rateLimitHeaders() }),
      () => answer(200, [{ n: 7 }]),
    ]);
    const wait = noWait();

    const result = await client({ wait }).getJson('/items', itemsSchema);

    expect(result.success && result.data.data).toEqual([{ n: 7 }]);
    expect(wait).toHaveBeenCalledExactlyOnceWith(3000);
    expect(calls()).toBe(2);
  });

  it('backs off 1 and then 2 minutes without retry-after, when waiting in place is allowed', async () => {
    sequence('/items', [
      () => answer(429, { message: SECONDARY_TEXT }),
      () => answer(403, { message: SECONDARY_TEXT }),
      () => answer(200, [{ n: 1 }]),
    ]);
    const wait = vi.fn<(ms: number) => Promise<void>>(() => Promise.resolve());

    const result = await client({
      wait,
      secondaryRetry: { maxRetries: 3, maxWaitMs: 300_000 },
    }).getJson('/items', itemsSchema);

    expect(result.success).toBe(true);
    expect(wait.mock.calls).toEqual([[60_000], [120_000]]);
  });

  it('returns the error with the wait when it is longer than the in-place limit', async () => {
    sequence('/items', [() => answer(403, { message: SECONDARY_TEXT }, { 'retry-after': '60' })]);
    const wait = noWait();

    const error = await failureOf(client({ wait }).getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubSecondaryRateLimitError);
    expect(error).toMatchObject({ retryAfterMs: 60_000, attempts: 1 });
    expect(wait).not.toHaveBeenCalled();
  });

  it('gives up after the allowed number of retries', async () => {
    const calls = sequence('/items', [() => answer(429, null, { 'retry-after': '1' })]);
    const wait = noWait();

    const error = await failureOf(
      client({ wait, secondaryRetry: { maxRetries: 2, maxWaitMs: 10_000 } }).getJson(
        '/items',
        itemsSchema,
      ),
    );

    expect(error).toMatchObject({ code: 'secondary-rate-limit', attempts: 3 });
    expect(wait).toHaveBeenCalledTimes(2);
    expect(calls()).toBe(3);
  });

  it('waits with a real timer by default', async () => {
    sequence('/items', [() => answer(429, null, { 'retry-after': '0' }), () => answer(200, [])]);

    const result = await createGitHubClient({ token: TEST_TOKEN, baseUrl: TEST_API }).getJson(
      '/items',
      itemsSchema,
    );

    expect(result.success).toBe(true);
  });
});

describe('createGitHubClient: getStatus', () => {
  it('treats the accepted statuses as answers', async () => {
    server.use(
      http.get(`${TEST_API}/starred/yes`, () => new HttpResponse(null, { status: 204 })),
      http.get(`${TEST_API}/starred/no`, () => answer(404, { message: 'Not Found' })),
    );

    const yes = await client().getStatus('/starred/yes', [204, 404]);
    const no = await client().getStatus('/starred/no', [204, 404]);

    expect(yes.success && yes.data.data).toBe(204);
    expect(no.success && no.data.data).toBe(404);
  });

  it('still maps other statuses and foreign URLs to errors', async () => {
    sequence('/starred/broken', [() => answer(401)]);

    expect(await failureOf(client().getStatus('/starred/broken', [204, 404]))).toBeInstanceOf(
      GitHubAuthError,
    );
    expect(
      await failureOf(client().getStatus('https://elsewhere.example.test/x', [204])),
    ).toBeInstanceOf(GitHubValidationError);
  });
});

describe('createGitHubClient: paginate', () => {
  const items = [1, 2, 3, 4, 5].map((n) => ({ n }));

  async function collect<T>(pages: AsyncIterable<T>): Promise<readonly T[]> {
    let collected: readonly T[] = [];
    for await (const page of pages) {
      collected = [...collected, page];
    }
    return collected;
  }

  it('follows Link rel="next" until the last page', async () => {
    server.use(pagedList('/items', items, { perPage: 2 }));

    const pages = await collect(client().paginate('/items?per_page=2', itemsSchema));

    expect(pages.map((page) => (page.success ? page.data.data.map((item) => item.n) : []))).toEqual(
      [[1, 2], [3, 4], [5]],
    );
  });

  it('stops after a page that fails', async () => {
    server.use(
      http.get(`${TEST_API}/items`, ({ request }) =>
        new URL(request.url).searchParams.get('page') === '2'
          ? answer(500)
          : answer(200, [{ n: 1 }], { link: `<${TEST_API}/items?page=2>; rel="next"` }),
      ),
    );

    const pages = await collect(client().paginate('/items', itemsSchema));

    expect(pages.map((page) => page.success)).toEqual([true, false]);
  });

  it('stops at maxPages', async () => {
    server.use(pagedList('/items', items, { perPage: 1 }));

    const pages = await collect(client().paginate('/items', itemsSchema, { maxPages: 2 }));

    expect(pages).toHaveLength(2);
  });
});
