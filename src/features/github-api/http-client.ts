// The GitHub REST client (PRD 3.5, 6.2): fixed headers, Link pagination, typed errors and Zod on
// every response body. Requests go only to the API base URL, so the token never reaches another
// host, and the token lives only inside the client: it is never logged or put into an error.
import { z } from 'zod';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubNotModifiedError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
  type GitHubApiError,
} from './errors';
import { parseLinkHeader, type LinkRelations } from './link-header';
import {
  classifyLimit,
  readRateLimit,
  retryAfterMs,
  secondaryBackoffMs,
  type RateLimitInfo,
} from './rate-limit';
import { issuePaths, restErrorBodySchema } from './schemas';

export const DEFAULT_API_BASE = 'https://api.github.com';
export const GITHUB_API_VERSION = '2026-03-10';
export const GITHUB_JSON = 'application/vnd.github+json';

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);
const PRIMARY_FALLBACK_WAIT_MS = 60_000;
/** GitHub's primary window is an hour; a reset further away is broken or hostile (security L2). */
export const MAX_RESET_WAIT_MS = 60 * 60_000;
const DEFAULT_MAX_PAGES = 1000;
/** A stalled request must not hold the sync lock (review L3). */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
/** A page of 100 repositories is well under 1 MB; a larger body is refused (security L4). */
export const MAX_BODY_BYTES = 5 * 1024 * 1024;

export interface SecondaryRetryPolicy {
  /** Retries done in place after a secondary rate limit. */
  readonly maxRetries: number;
  /** The longest wait done in place; a longer one returns the error for the caller to schedule. */
  readonly maxWaitMs: number;
}

/** Short waits only: a service worker must not sleep for minutes (it schedules an alarm). */
export const DEFAULT_SECONDARY_RETRY: SecondaryRetryPolicy = { maxRetries: 3, maxWaitMs: 10_000 };

export interface GitHubClientOptions {
  readonly token: string;
  /** Defaults to the build's `WXT_GITHUB_API_BASE`, else GitHub. */
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly wait?: (ms: number) => Promise<void>;
  readonly clock?: Clock;
  readonly secondaryRetry?: SecondaryRetryPolicy;
  /** A request that has not answered by then fails as a network error; 30 seconds by default. */
  readonly requestTimeoutMs?: number;
}

export interface RequestOptions {
  /**
   * GET by default; PUT and DELETE only for a write that answers with a status: starring (T3.25)
   * and unstarring (T6.07).
   */
  readonly method?: 'GET' | 'PUT' | 'DELETE';
  /** The Accept header; GitHub's JSON media type by default. */
  readonly accept?: string;
  /** Sends `If-None-Match`; a 304 answer becomes `GitHubNotModifiedError`. */
  readonly etag?: string;
  readonly signal?: AbortSignal;
}

export interface PaginateOptions extends RequestOptions {
  /** A safety bound on the number of pages fetched. */
  readonly maxPages?: number;
}

export interface GitHubResponse<T> {
  readonly data: T;
  readonly status: number;
  readonly etag: string | null;
  readonly links: LinkRelations;
  /** Link `rel="next"`, or null on the last page. */
  readonly nextUrl: string | null;
  readonly rateLimit: RateLimitInfo;
  /** `x-oauth-scopes` of a classic token; null for a fine-grained token, which sends none. */
  readonly oauthScopes: readonly string[] | null;
}

export type GitHubResult<T> = Result<GitHubResponse<T>, GitHubApiError>;

export interface GitHubClient {
  readonly baseUrl: string;
  /** GET and validate a JSON body. `pathOrUrl` is `/path?query` or an absolute URL on the base. */
  readonly getJson: <T>(
    pathOrUrl: string,
    schema: z.ZodType<T>,
    options?: RequestOptions,
  ) => Promise<GitHubResult<T>>;
  /** GET without reading a body; the `accepted` statuses (say 204 and 404) are answers. */
  readonly getStatus: (
    pathOrUrl: string,
    accepted: readonly number[],
    options?: RequestOptions,
  ) => Promise<GitHubResult<number>>;
  /** Yields each page, following Link `rel="next"`; stops after the first failed page. */
  readonly paginate: <T>(
    pathOrUrl: string,
    schema: z.ZodType<T>,
    options?: PaginateOptions,
  ) => AsyncGenerator<GitHubResult<T>, void, undefined>;
}

function isAllowedBase(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  const secure =
    url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname));
  return secure && url.username === '' && url.password === '' && url.search === '' && !url.hash;
}

const apiBaseSchema = z
  .string()
  .refine(isAllowedBase)
  .transform((value) => new URL(value).href.replace(/\/+$/, ''));

/**
 * The API base URL: `raw` (the build's `WXT_GITHUB_API_BASE`; E2E builds point it at a local
 * mock server, A3) or GitHub. An invalid value throws, so a misconfigured build fails loudly
 * instead of quietly calling the real API.
 */
export function resolveApiBase(raw: unknown): string {
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_API_BASE;
  }
  const parsed = apiBaseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new RangeError('WXT_GITHUB_API_BASE must be an https URL, or http on a loopback host.');
  }
  return parsed.data;
}

/**
 * Security review M1: the build modes that may read WXT_GITHUB_API_BASE. A release build always
 * talks to GitHub, whatever its environment held, so the token never goes to a local port.
 */
const API_BASE_OVERRIDE_MODES: ReadonlySet<string> = new Set(['e2e', 'development', 'test']);

/** The API base for a build mode: WXT_GITHUB_API_BASE in E2E, development and test builds only. */
export function apiBaseForMode(mode: unknown, raw: unknown): string {
  return typeof mode === 'string' && API_BASE_OVERRIDE_MODES.has(mode)
    ? resolveApiBase(raw)
    : DEFAULT_API_BASE;
}

/** The API base of this build (M1); the GraphQL client uses it too, so both reach one host. */
export function configuredApiBase(): string {
  const raw: unknown = import.meta.env.WXT_GITHUB_API_BASE;
  return apiBaseForMode(import.meta.env.MODE, raw);
}

interface Context {
  readonly token: string;
  readonly baseUrl: string;
  readonly fetch: typeof fetch;
  readonly wait: (ms: number) => Promise<void>;
  readonly clock: Clock;
  readonly retry: SecondaryRetryPolicy;
  readonly timeoutMs: number;
}

/** A path on the base, or an absolute URL already on it (Link headers, saved checkpoints). */
function resolveUrl(baseUrl: string, pathOrUrl: string): string | null {
  if (pathOrUrl.startsWith('/') && !pathOrUrl.startsWith('//')) {
    return `${baseUrl}${pathOrUrl}`;
  }
  return pathOrUrl.startsWith(`${baseUrl}/`) ? pathOrUrl : null;
}

function requestInit(token: string, options: RequestOptions, signal: AbortSignal): RequestInit {
  return {
    method: options.method ?? 'GET',
    headers: {
      Accept: options.accept ?? GITHUB_JSON,
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': GITHUB_API_VERSION,
      ...(options.etag === undefined ? {} : { 'If-None-Match': options.etag }),
    },
    // Gate G6 interim default (spike not run yet): no conditional requests, so the browser
    // cache must not revalidate with ETags on its own either.
    cache: 'no-store',
    // No cookies, and no redirect: a URL resolved on the base stays the only one asked, so no
    // other host can answer for the API (review L8, security L3).
    credentials: 'omit',
    redirect: 'error',
    signal,
  };
}

async function fetchOnce(
  context: Context,
  url: string,
  options: RequestOptions,
): Promise<Result<Response, GitHubNetworkError>> {
  const timeout = AbortSignal.timeout(context.timeoutMs);
  const signal =
    options.signal === undefined ? timeout : AbortSignal.any([options.signal, timeout]);
  try {
    return ok(await context.fetch(url, requestInit(context.token, options, signal)));
  } catch (thrown) {
    // A timeout is a network failure to retry, not the caller's cancel (review L3).
    const aborted =
      options.signal?.aborted === true ||
      (thrown instanceof DOMException && thrown.name === 'AbortError' && !timeout.aborted);
    return err(new GitHubNetworkError(aborted));
  }
}

function isOversized(response: Response): boolean {
  return Number(response.headers.get('content-length') ?? 0) > MAX_BODY_BYTES;
}

async function readErrorMessage(response: Response): Promise<string | null> {
  if (isOversized(response)) {
    return null;
  }
  try {
    const parsed = restErrorBodySchema.safeParse(await response.json());
    return parsed.success ? parsed.data.message : null;
  } catch {
    return null;
  }
}

interface Failure {
  readonly error: GitHubApiError;
  /** Set for a secondary limit: how long to wait before retrying. */
  readonly retryInMs: number | null;
}

async function toFailure(response: Response, attempt: number, now: number): Promise<Failure> {
  const { status, headers } = response;
  if (status === 304) {
    return { error: new GitHubNotModifiedError(headers.get('etag')), retryInMs: null };
  }
  if (status === 401) {
    return { error: new GitHubAuthError(), retryInMs: null };
  }
  const limit = classifyLimit(status, headers, await readErrorMessage(response));
  if (limit === 'primary') {
    const reset = readRateLimit(headers).resetAt ?? now + PRIMARY_FALLBACK_WAIT_MS;
    const resetAt = Math.min(reset, now + MAX_RESET_WAIT_MS);
    return { error: new GitHubRateLimitError(resetAt), retryInMs: null };
  }
  if (limit === 'secondary') {
    const delay = secondaryBackoffMs(attempt, retryAfterMs(headers, now));
    return { error: new GitHubSecondaryRateLimitError(delay, attempt + 1), retryInMs: delay };
  }
  return { error: new GitHubHttpError(status), retryInMs: null };
}

async function send(
  context: Context,
  url: string,
  accepted: readonly number[],
  options: RequestOptions,
  attempt = 0,
): Promise<Result<Response, GitHubApiError>> {
  const sent = await fetchOnce(context, url, options);
  if (!sent.success || sent.data.ok || accepted.includes(sent.data.status)) {
    return sent;
  }
  const failure = await toFailure(sent.data, attempt, context.clock.now());
  const delay = failure.retryInMs;
  if (delay === null || attempt >= context.retry.maxRetries || delay > context.retry.maxWaitMs) {
    return err(failure.error);
  }
  await context.wait(delay);
  return send(context, url, accepted, options, attempt + 1);
}

function readScopes(headers: Headers): readonly string[] | null {
  const raw = headers.get('x-oauth-scopes');
  return raw === null
    ? null
    : raw
        .split(',')
        .map((scope) => scope.trim())
        .filter((scope) => scope !== '');
}

function describeResponse<T>(response: Response, data: T): GitHubResponse<T> {
  const links = parseLinkHeader(response.headers.get('link'));
  return {
    data,
    status: response.status,
    etag: response.headers.get('etag'),
    links,
    nextUrl: links.next ?? null,
    rateLimit: readRateLimit(response.headers),
    oauthScopes: readScopes(response.headers),
  };
}

async function readBody<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<Result<T, GitHubValidationError>> {
  if (isOversized(response)) {
    return err(new GitHubValidationError(['(body)']));
  }
  try {
    const parsed = schema.safeParse(await response.json());
    return parsed.success
      ? ok(parsed.data)
      : err(new GitHubValidationError(issuePaths(parsed.error)));
  } catch {
    return err(new GitHubValidationError(['(body)']));
  }
}

async function getJson<T>(
  context: Context,
  pathOrUrl: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<GitHubResult<T>> {
  const url = resolveUrl(context.baseUrl, pathOrUrl);
  if (url === null) {
    return err(new GitHubValidationError(['url']));
  }
  const sent = await send(context, url, [], options);
  if (!sent.success) {
    return sent;
  }
  const body = await readBody(sent.data, schema);
  return body.success ? ok(describeResponse(sent.data, body.data)) : body;
}

async function getStatus(
  context: Context,
  pathOrUrl: string,
  accepted: readonly number[],
  options: RequestOptions = {},
): Promise<GitHubResult<number>> {
  const url = resolveUrl(context.baseUrl, pathOrUrl);
  if (url === null) {
    return err(new GitHubValidationError(['url']));
  }
  const sent = await send(context, url, accepted, options);
  return sent.success ? ok(describeResponse(sent.data, sent.data.status)) : sent;
}

async function* paginate<T>(
  context: Context,
  pathOrUrl: string,
  schema: z.ZodType<T>,
  options: PaginateOptions = {},
): AsyncGenerator<GitHubResult<T>, void, undefined> {
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
  let next: string | null = pathOrUrl;
  for (let page = 0; next !== null && page < maxPages; page += 1) {
    const result: GitHubResult<T> = await getJson(context, next, schema, options);
    yield result;
    next = result.success ? result.data.nextUrl : null;
  }
}

function waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const context: Context = {
    token: options.token,
    baseUrl: options.baseUrl === undefined ? configuredApiBase() : resolveApiBase(options.baseUrl),
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    wait: options.wait ?? waitFor,
    clock: options.clock ?? systemClock,
    retry: options.secondaryRetry ?? DEFAULT_SECONDARY_RETRY,
    timeoutMs: options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
  };
  return {
    baseUrl: context.baseUrl,
    getJson: (pathOrUrl, schema, requestOptions) =>
      getJson(context, pathOrUrl, schema, requestOptions),
    getStatus: (pathOrUrl, accepted, requestOptions) =>
      getStatus(context, pathOrUrl, accepted, requestOptions),
    paginate: (pathOrUrl, schema, paginateOptions) =>
      paginate(context, pathOrUrl, schema, paginateOptions),
  };
}
