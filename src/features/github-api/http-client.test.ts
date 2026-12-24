import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { pagedList, rateLimitHeaders, TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  TEST_TOKEN,
  answer,
  failureOf,
  sequence,
  testClient as client,
} from '../../../tests/support/github-client';
import { fixedClock } from '@/shared/time/clock';
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubNotModifiedError,
  GitHubRateLimitError,
  GitHubValidationError,
} from './errors';
import {
  DEFAULT_API_BASE,
  GITHUB_API_VERSION,
  apiBaseForMode,
  createGitHubClient,
  resolveApiBase,
} from './http-client';

const itemsSchema = z.array(z.object({ n: z.number() }));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('resolveApiBase', () => {
  it('uses GitHub when WXT_GITHUB_API_BASE is not set', () => {
    expect(DEFAULT_API_BASE).toBe('https://api.github.com');
    expect(resolveApiBase(undefined)).toBe(DEFAULT_API_BASE);
    expect(resolveApiBase('')).toBe(DEFAULT_API_BASE);
  });

  it('accepts an https base, and http only on a loopback host (the E2E mock server)', () => {
    expect(resolveApiBase('https://ghe.example.test/api/v3/')).toBe(
      'https://ghe.example.test/api/v3',
    );
    expect(resolveApiBase('http://localhost:4010')).toBe('http://localhost:4010');
    expect(resolveApiBase('http://127.0.0.1:4010/')).toBe('http://127.0.0.1:4010');
  });

  it.each([
    'http://api.example.test',
    'ftp://api.example.test',
    'not a url',
    'https://user:secret@api.example.test',
    'https://api.example.test/?debug=1',
    42,
  ])('rejects %j instead of quietly falling back to GitHub', (raw) => {
    expect(() => resolveApiBase(raw)).toThrow(RangeError);
  });

  it('reads WXT_GITHUB_API_BASE when the client gets no base URL', () => {
    vi.stubEnv('WXT_GITHUB_API_BASE', 'http://localhost:4010/');

    expect(createGitHubClient({ token: TEST_TOKEN }).baseUrl).toBe('http://localhost:4010');
  });
});

// Security review M1: only E2E, development and test builds may point the client elsewhere, so a
// release build can never send the token to a local port, whatever its environment held.
describe('apiBaseForMode', () => {
  it.each(['e2e', 'development', 'test'])('uses WXT_GITHUB_API_BASE in a %s build', (mode) => {
    expect(apiBaseForMode(mode, 'http://127.0.0.1:43117/')).toBe('http://127.0.0.1:43117');
    expect(apiBaseForMode(mode, undefined)).toBe(DEFAULT_API_BASE);
  });

  it.each(['production', 'staging', '', undefined, 3])(
    'ignores WXT_GITHUB_API_BASE in a %j build and uses GitHub',
    (mode) => {
      expect(apiBaseForMode(mode, 'http://localhost:4010')).toBe(DEFAULT_API_BASE);
      expect(apiBaseForMode(mode, 'not a url')).toBe(DEFAULT_API_BASE);
    },
  );

  it('still rejects an invalid base in the modes that read it', () => {
    expect(() => apiBaseForMode('e2e', 'http://api.example.test')).toThrow(RangeError);
  });

  it('builds a production client for GitHub even when the variable is set', () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('WXT_GITHUB_API_BASE', 'http://localhost:4010/');

    expect(createGitHubClient({ token: TEST_TOKEN }).baseUrl).toBe(DEFAULT_API_BASE);
  });
});

describe('createGitHubClient: requests', () => {
  it('sends the bearer token, the API version and the GitHub JSON media type', async () => {
    const seen = vi.fn<(request: Request) => void>();
    server.use(pagedList('/items', [{ n: 1 }], { onRequest: seen }));

    const result = await client().getJson('/items', itemsSchema);

    expect(result.success).toBe(true);
    const headers = seen.mock.calls[0]?.[0].headers;
    expect(headers?.get('authorization')).toBe(`Bearer ${TEST_TOKEN}`);
    expect(headers?.get('x-github-api-version')).toBe(GITHUB_API_VERSION);
    expect(GITHUB_API_VERSION).toBe('2026-03-10');
    expect(headers?.get('accept')).toBe('application/vnd.github+json');
    expect(headers?.get('if-none-match')).toBeNull();
  });

  it('sends no cookies, follows no redirect and bypasses the browser cache', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json([])));

    await client({ fetch }).getJson('/items', itemsSchema);

    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
  });

  it('sends another Accept header and If-None-Match when asked', async () => {
    const seen = vi.fn<(request: Request) => void>();
    server.use(pagedList('/items', [], { onRequest: seen }));

    await client().getJson('/items', itemsSchema, {
      accept: 'application/vnd.github.star+json',
      etag: '"etag-1"',
    });

    const headers = seen.mock.calls[0]?.[0].headers;
    expect(headers?.get('accept')).toBe('application/vnd.github.star+json');
    expect(headers?.get('if-none-match')).toBe('"etag-1"');
  });

  it('returns the validated body with links, etag, rate limit and token scopes', async () => {
    server.use(
      http.get(`${TEST_API}/items`, () =>
        HttpResponse.json([{ n: 1, extra: true }], {
          headers: {
            ...rateLimitHeaders(4321),
            etag: '"etag-2"',
            link: `<${TEST_API}/items?page=2>; rel="next", <${TEST_API}/items?page=9>; rel="last"`,
            'x-oauth-scopes': 'public_repo, read:user',
          },
        }),
      ),
    );

    const result = await client().getJson('/items', itemsSchema);

    expect(result).toEqual({
      success: true,
      data: {
        data: [{ n: 1 }],
        status: 200,
        etag: '"etag-2"',
        links: { next: `${TEST_API}/items?page=2`, last: `${TEST_API}/items?page=9` },
        nextUrl: `${TEST_API}/items?page=2`,
        rateLimit: {
          limit: 5000,
          remaining: 4321,
          used: 679,
          resetAt: 1_900_000_000_000,
          resource: 'core',
        },
        oauthScopes: ['public_repo', 'read:user'],
        tokenExpiresAt: null,
      },
    });
  });

  it('reports no scopes and no next page for a fine-grained token on the last page', async () => {
    server.use(pagedList('/items', [{ n: 1 }]));

    const result = await client().getJson('/items', itemsSchema);

    expect(result.success && result.data.oauthScopes).toBeNull();
    expect(result.success && result.data.nextUrl).toBeNull();
  });

  it('accepts an absolute URL on the API base, as Link headers give', async () => {
    server.use(pagedList('/items', [{ n: 1 }]));

    const result = await client().getJson(`${TEST_API}/items?page=1`, itemsSchema);

    expect(result.success).toBe(true);
  });

  it.each([
    'https://elsewhere.example.test/items',
    'https://api.example.test.elsewhere.example/items',
    '//elsewhere.example.test/items',
    'items',
  ])('refuses %s, so the token never leaves the API base', async (url) => {
    const error = await failureOf(client().getJson(url, itemsSchema));

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(error).toMatchObject({ paths: ['url'] });
  });
});

describe('createGitHubClient: validation', () => {
  it('rejects a body of the wrong shape and names the fields, not the values', async () => {
    server.use(http.get(`${TEST_API}/items`, () => HttpResponse.json([{ n: 'example-secret' }])));

    const error = await failureOf(client().getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(error).toMatchObject({ paths: ['0.n'] });
    expect(JSON.stringify(error)).not.toContain('example-secret');
  });

  it('rejects a body that is not JSON', async () => {
    server.use(http.get(`${TEST_API}/items`, () => HttpResponse.text('<html>')));

    const error = await failureOf(client().getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(error).toMatchObject({ paths: ['(body)'] });
  });
});

describe('createGitHubClient: errors', () => {
  it('maps 401 to GitHubAuthError', async () => {
    sequence('/items', [() => answer(401, { message: 'Bad credentials' })]);

    expect(await failureOf(client().getJson('/items', itemsSchema))).toBeInstanceOf(
      GitHubAuthError,
    );
  });

  it.each([403, 429])(
    'maps %i with x-ratelimit-remaining 0 to GitHubRateLimitError with resetAt',
    async (status) => {
      const now = Date.UTC(2026, 10, 3, 9, 30, 0);
      const resetSeconds = now / 1000 + 1200;
      sequence('/items', [
        () =>
          answer(status, { message: 'API rate limit exceeded' }, rateLimitHeaders(0, resetSeconds)),
      ]);

      const error = await failureOf(
        client({ clock: fixedClock(now) }).getJson('/items', itemsSchema),
      );

      expect(error).toBeInstanceOf(GitHubRateLimitError);
      expect(error).toMatchObject({ resetAt: resetSeconds * 1000 });
    },
  );

  it('waits at most an hour for a reset time further away (security review L2)', async () => {
    const now = Date.UTC(2026, 10, 3, 9, 30, 0);
    sequence('/items', [() => answer(403, null, rateLimitHeaders(0, now / 1000 + 86_400))]);

    const error = await failureOf(
      client({ clock: fixedClock(now) }).getJson('/items', itemsSchema),
    );

    expect(error).toMatchObject({ resetAt: now + 60 * 60_000 });
  });

  it('waits one minute after a primary limit that has no reset header', async () => {
    const now = Date.UTC(2026, 10, 3, 9, 30, 0);
    sequence('/items', [() => answer(403, null, { 'x-ratelimit-remaining': '0' })]);

    const error = await failureOf(
      client({ clock: fixedClock(now) }).getJson('/items', itemsSchema),
    );

    expect(error).toMatchObject({ resetAt: now + 60_000 });
  });

  it('maps 403 without a rate limit (a missing permission) to GitHubHttpError', async () => {
    sequence('/items', [
      () => answer(403, { message: 'Resource not accessible' }, rateLimitHeaders()),
    ]);

    const error = await failureOf(client().getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(error).toMatchObject({ status: 403 });
  });

  it('maps 304 to GitHubNotModifiedError with the etag', async () => {
    server.use(
      http.get(
        `${TEST_API}/items`,
        () => new HttpResponse(null, { status: 304, headers: { etag: '"etag-1"' } }),
      ),
    );

    const error = await failureOf(client().getJson('/items', itemsSchema, { etag: '"etag-1"' }));

    expect(error).toBeInstanceOf(GitHubNotModifiedError);
    expect(error).toMatchObject({ etag: '"etag-1"' });
  });

  it.each([404, 422, 500])('maps %i to GitHubHttpError with the status', async (status) => {
    sequence('/items', [() => answer(status, { message: 'failed' })]);

    const error = await failureOf(client().getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(error).toMatchObject({ status });
  });

  it('maps a network failure to GitHubNetworkError', async () => {
    server.use(http.get(`${TEST_API}/items`, () => HttpResponse.error()));

    const error = await failureOf(client().getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubNetworkError);
    expect(error).toMatchObject({ aborted: false });
  });

  it('maps an aborted request to GitHubNetworkError with aborted set', async () => {
    server.use(pagedList('/items', []));
    const controller = new AbortController();
    controller.abort();

    const error = await failureOf(
      client().getJson('/items', itemsSchema, { signal: controller.signal }),
    );

    expect(error).toBeInstanceOf(GitHubNetworkError);
    expect(error).toMatchObject({ aborted: true });
  });

  it('gives up on a request that does not answer in time, as a network error', async () => {
    server.use(http.get(`${TEST_API}/stalled`, () => new Promise<Response>(() => undefined)));

    const error = await failureOf(
      client({ requestTimeoutMs: 20 }).getJson('/stalled', itemsSchema),
    );

    expect(error).toBeInstanceOf(GitHubNetworkError);
    expect(error).toMatchObject({ aborted: false });
  });

  it('refuses a redirect, so no other host answers for the API (security review L3)', async () => {
    server.use(
      http.get(
        `${TEST_API}/moved`,
        () =>
          new HttpResponse(null, {
            status: 302,
            headers: { location: 'https://elsewhere.example.test/items' },
          }),
      ),
      http.get('https://elsewhere.example.test/items', () => HttpResponse.json([{ n: 1 }])),
    );

    const error = await failureOf(client().getJson('/moved', itemsSchema));

    expect(error).toBeInstanceOf(GitHubNetworkError);
    expect(error).toMatchObject({ aborted: false });
  });

  it('refuses a body larger than the client reads', async () => {
    const fetch = () =>
      Promise.resolve(
        new Response('[]', {
          headers: { 'content-type': 'application/json', 'content-length': '9000000' },
        }),
      );

    const error = await failureOf(client({ fetch }).getJson('/items', itemsSchema));

    expect(error).toBeInstanceOf(GitHubValidationError);
  });

  it('never puts the token into an error', async () => {
    const errors = await Promise.all(
      [401, 403, 404, 500].map(async (status) => {
        const path = `/status-${String(status)}`;
        server.use(http.get(`${TEST_API}${path}`, () => answer(status, { message: TEST_TOKEN })));
        return failureOf(client().getJson(path, itemsSchema));
      }),
    );

    for (const error of errors) {
      expect(JSON.stringify(error)).not.toContain(TEST_TOKEN);
      expect(String(error)).not.toContain(TEST_TOKEN);
      expect(error.message).not.toContain(TEST_TOKEN);
    }
  });
});
