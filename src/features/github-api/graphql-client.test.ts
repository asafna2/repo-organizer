import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import {
  GRAPHQL_URL,
  graphqlHandler,
  graphqlJson,
  type GraphQLBody,
} from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { TEST_TOKEN, failureOf, successOf } from '../../../tests/support/github-client';
import { fixedClock } from '@/shared/time/clock';
import {
  GitHubAuthError,
  GitHubGraphQLError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
} from './errors';
import { createGraphQLClient, type GraphQLClientOptions } from './graphql-client';
import { DEFAULT_API_BASE, GITHUB_API_VERSION } from './http-client';

const NOW = Date.parse('2026-11-03T10:00:00Z');
const viewerSchema = z.object({ viewer: z.object({ login: z.string() }) });
const QUERY = 'query Viewer { viewer { login } }';

function client(overrides: Partial<GraphQLClientOptions> = {}) {
  return createGraphQLClient({
    token: TEST_TOKEN,
    baseUrl: TEST_API,
    clock: fixedClock(NOW),
    ...overrides,
  });
}

function answerOnce(response: () => Response): void {
  server.use(graphqlHandler(() => response()));
}

describe('graphql-client: the request (T3.24)', () => {
  it('posts the query and its variables to /graphql with the REST client headers', async () => {
    let seen: { body: GraphQLBody; headers: Headers } | null = null;
    server.use(
      graphqlHandler(
        () => graphqlJson({ data: { viewer: { login: 'example-user' } } }),
        (body, request) => {
          seen = { body, headers: request.headers };
        },
      ),
    );

    const answer = await successOf(client().query(QUERY, { first: 2 }, viewerSchema));

    expect(answer.data).toEqual({ viewer: { login: 'example-user' } });
    expect(answer.errors).toEqual([]);
    expect(answer.rateLimit).toMatchObject({ remaining: 4999, resource: 'graphql' });
    expect(seen).not.toBeNull();
    const { body, headers } = seen as unknown as { body: GraphQLBody; headers: Headers };
    expect(body).toEqual({ query: QUERY, variables: { first: 2 } });
    expect(headers.get('authorization')).toBe(`Bearer ${TEST_TOKEN}`);
    expect(headers.get('x-github-api-version')).toBe(GITHUB_API_VERSION);
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.get('accept')).toBe('application/vnd.github+json');
  });

  it('never follows redirects, never sends cookies and never uses the HTTP cache', async () => {
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(graphqlJson({ data: { viewer: { login: 'example-user' } } })),
    );

    await successOf(client({ fetch: fetchSpy }).query(QUERY, {}, viewerSchema));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe(GRAPHQL_URL);
    expect(init).toMatchObject({
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
    });
  });

  it('only talks to an https base, or http on a loopback host', () => {
    expect(client().endpoint).toBe(GRAPHQL_URL);
    expect(client({ baseUrl: 'http://127.0.0.1:8787' }).endpoint).toBe(
      'http://127.0.0.1:8787/graphql',
    );
    expect(() => client({ baseUrl: 'http://api.example.test' })).toThrow(RangeError);
  });
});

describe('graphql-client: answers with errors', () => {
  it('returns the errors about single items together with the data, without their messages', async () => {
    answerOnce(() =>
      graphqlJson({
        data: { viewer: { login: 'example-user' } },
        errors: [{ type: 'NOT_FOUND', path: ['nodes', 1], message: 'example-org/private-name' }],
      }),
    );

    const answer = await successOf(client().query(QUERY, {}, viewerSchema));

    expect(answer.errors).toEqual([{ type: 'NOT_FOUND', path: ['nodes', 1] }]);
    expect(JSON.stringify(answer)).not.toContain('private-name');
  });

  it('fails with the error types when HTTP 200 carries errors and no data', async () => {
    answerOnce(() =>
      graphqlJson({ data: null, errors: [{ type: 'FORBIDDEN', message: 'x' }, { message: 'y' }] }),
    );

    const error = await failureOf(client().query(QUERY, {}, viewerSchema));

    expect(error).toBeInstanceOf(GitHubGraphQLError);
    expect(error).toMatchObject({ code: 'graphql', types: ['FORBIDDEN', 'UNKNOWN'] });
  });

  it('turns a RATE_LIMITED error into a rate limit error, even with HTTP 200', async () => {
    // A reset 20 minutes away: one further than an hour is clamped (see the hardening below).
    const resetSeconds = NOW / 1000 + 1200;
    answerOnce(() =>
      HttpResponse.json(
        { errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] },
        { headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(resetSeconds) } },
      ),
    );

    const error = await failureOf(client().query(QUERY, {}, viewerSchema));

    expect(error).toBeInstanceOf(GitHubRateLimitError);
    expect(error).toMatchObject({ resetAt: resetSeconds * 1000 });
  });

  it('checks the data with the caller schema', async () => {
    answerOnce(() => graphqlJson({ data: { viewer: { name: 'no login' } } }));

    const error = await failureOf(client().query(QUERY, {}, viewerSchema));

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(error).toMatchObject({ paths: ['viewer.login'] });
  });

  it('refuses a body that is not JSON, not an object, or too large', async () => {
    const bodies = [
      () => new HttpResponse('not json', { headers: { 'content-type': 'application/json' } }),
      () => graphqlJson([1, 2]),
      () => graphqlJson({ data: { viewer: { login: 'x'.repeat(2000) } } }),
      () => new HttpResponse('{}', { headers: { 'content-length': '99999999' } }),
    ];

    for (const body of bodies) {
      answerOnce(body);
      const error = await failureOf(client({ maxBodyChars: 1000 }).query(QUERY, {}, viewerSchema));
      expect(error).toBeInstanceOf(GitHubValidationError);
    }
  });
});

describe('graphql-client: HTTP and network failures', () => {
  it('maps 401, rate limits and other statuses like the REST client', async () => {
    const cases = [
      { response: () => graphqlJson({ message: 'Bad credentials' }, 401), type: GitHubAuthError },
      {
        response: () =>
          HttpResponse.json(
            { message: 'API rate limit exceeded' },
            {
              status: 403,
              headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' },
            },
          ),
        type: GitHubRateLimitError,
      },
      {
        response: () =>
          HttpResponse.json(
            { message: 'You have exceeded a secondary rate limit.' },
            { status: 403, headers: { 'retry-after': '30' } },
          ),
        type: GitHubSecondaryRateLimitError,
      },
      { response: () => graphqlJson({ message: 'Forbidden' }, 403), type: GitHubHttpError },
      { response: () => new HttpResponse('down', { status: 502 }), type: GitHubHttpError },
    ];

    for (const { response, type } of cases) {
      answerOnce(response);
      expect(await failureOf(client().query(QUERY, {}, viewerSchema))).toBeInstanceOf(type);
    }
  });

  it('waits for the rate limit reset, or a minute when GitHub gives none', async () => {
    answerOnce(() => graphqlJson({ errors: [{ type: 'RATE_LIMITED' }] }, 429));

    const error = await failureOf(client().query(QUERY, {}, viewerSchema));

    expect(error).toBeInstanceOf(GitHubSecondaryRateLimitError);
    answerOnce(() => HttpResponse.json({ errors: [{ type: 'RATE_LIMITED' }] }, { headers: {} }));
    expect(await failureOf(client().query(QUERY, {}, viewerSchema))).toMatchObject({
      resetAt: NOW + 60_000,
    });
  });

  it('reports a network failure, a timeout and an abort as network errors', async () => {
    server.use(http.post(GRAPHQL_URL, () => HttpResponse.error()));
    expect(await failureOf(client().query(QUERY, {}, viewerSchema))).toMatchObject({
      code: 'network',
      aborted: false,
    });

    // Like fetch: rejects at once when the signal is already aborted, else when it aborts.
    const hanging = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          const fail = () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          };
          if (signal?.aborted === true) {
            fail();
          } else {
            signal?.addEventListener('abort', fail);
          }
        }),
    );
    const timedOut = await failureOf(
      client({ fetch: hanging, timeoutMs: 10 }).query(QUERY, {}, viewerSchema),
    );
    expect(timedOut).toBeInstanceOf(GitHubNetworkError);
    expect(timedOut).toMatchObject({ aborted: false });

    const controller = new AbortController();
    controller.abort();
    const aborted = await failureOf(
      client({ fetch: hanging }).query(QUERY, {}, viewerSchema, { signal: controller.signal }),
    );
    expect(aborted).toMatchObject({ code: 'network', aborted: true });
  });

  it('never puts the token into an error', async () => {
    answerOnce(() => graphqlJson({ message: 'Bad credentials' }, 401));

    const error = await failureOf(client().query(QUERY, {}, viewerSchema));

    expect(JSON.stringify(error)).not.toContain(TEST_TOKEN);
    expect(error.message).not.toContain(TEST_TOKEN);
  });
});

// The hardening of the REST client applies to GraphQL too: the M1-safe API base, the one-hour
// clamp on a reset time (L2) and the size cap on error bodies (L4).
describe('graphql-client: the hardening of the REST client', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('builds a release client for GitHub even when WXT_GITHUB_API_BASE is set (M1)', () => {
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('WXT_GITHUB_API_BASE', 'http://127.0.0.1:43117/');

    expect(createGraphQLClient({ token: TEST_TOKEN }).endpoint).toBe(`${DEFAULT_API_BASE}/graphql`);
  });

  it('reads WXT_GITHUB_API_BASE in an E2E build, like the REST client', () => {
    vi.stubEnv('MODE', 'e2e');
    vi.stubEnv('WXT_GITHUB_API_BASE', 'http://127.0.0.1:43117/');

    expect(createGraphQLClient({ token: TEST_TOKEN }).endpoint).toBe(
      'http://127.0.0.1:43117/graphql',
    );
  });

  it('waits at most an hour for a reset time further away (security review L2)', async () => {
    const farReset = {
      'x-ratelimit-remaining': '0',
      'x-ratelimit-reset': String(NOW / 1000 + 86_400),
    };
    answerOnce(() =>
      HttpResponse.json({ message: 'API rate limit exceeded' }, { status: 403, headers: farReset }),
    );
    expect(await failureOf(client().query(QUERY, {}, viewerSchema))).toMatchObject({
      resetAt: NOW + 60 * 60_000,
    });

    answerOnce(() =>
      HttpResponse.json({ errors: [{ type: 'RATE_LIMITED' }] }, { headers: farReset }),
    );
    expect(await failureOf(client().query(QUERY, {}, viewerSchema))).toMatchObject({
      resetAt: NOW + 60 * 60_000,
    });
  });

  it('does not read an error body above the size cap (security review L4)', async () => {
    const message = JSON.stringify({ message: 'You have exceeded a secondary rate limit.' });
    const fetch = () =>
      Promise.resolve(
        new Response(message, {
          status: 403,
          headers: { 'content-type': 'application/json', 'content-length': '99999999' },
        }),
      );

    const error = await failureOf(
      client({ fetch, maxBodyChars: 1000 }).query(QUERY, {}, viewerSchema),
    );

    expect(error).toBeInstanceOf(GitHubHttpError);
  });
});
