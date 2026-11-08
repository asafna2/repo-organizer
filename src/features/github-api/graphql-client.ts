// The GitHub GraphQL client (T3.24; PRD 3.5, 6.2): POST /graphql on the API base only, with the
// REST client's headers, so the token never reaches another host. The default base comes from
// the REST client's resolver, so a release build always talks to GitHub (security review M1). A
// request never follows a redirect, never sends cookies, never uses the HTTP cache, and gives up
// after a timeout; a body (an error body too) above the size cap is not read, and a reset time
// waits at most an hour (security review L2, L4). Statuses map to the REST client's typed errors.
// An HTTP 200 answer passes Zod twice: its envelope, then `data` with the caller's schema.
// RATE_LIMITED is a rate limit; errors without data fail the request with their types; errors
// next to data come back to the caller, who decides (an error about one requested item is an
// answer there). Error messages are dropped, since they may name private repositories, and the
// token is never logged or put into an error. Secondary limits are returned, not waited out:
// callers schedule.
import { z } from 'zod';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  GitHubAuthError,
  GitHubGraphQLError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
  type GitHubApiError,
} from './errors';
import { readCappedText } from './body-reader';
import {
  GITHUB_API_VERSION,
  GITHUB_JSON,
  MAX_RESET_WAIT_MS,
  configuredApiBase,
  resolveApiBase,
} from './http-client';
import {
  classifyLimit,
  readRateLimit,
  retryAfterMs,
  secondaryBackoffMs,
  type RateLimitInfo,
} from './rate-limit';
import { issuePaths } from './schemas';

export const GRAPHQL_PATH = '/graphql';
export const DEFAULT_GRAPHQL_TIMEOUT_MS = 30_000;
/**
 * A larger answer is refused; 100 repositories are well under 1 MB. Security review LOW-3 (round
 * 3): counted in bytes of the stream as it is read, so the name's "chars" is an upper bound.
 */
export const MAX_GRAPHQL_BODY_CHARS = 5 * 1024 * 1024;
const PRIMARY_FALLBACK_WAIT_MS = 60_000;

export interface GraphQLClientOptions {
  readonly token: string;
  /** The REST client's base by default (WXT_GITHUB_API_BASE only in E2E and test builds). */
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly clock?: Clock;
  readonly timeoutMs?: number;
  readonly maxBodyChars?: number;
}

/** A GraphQL error without its message: GitHub's type (NOT_FOUND, ...) and the path it is at. */
export interface GraphQLErrorItem {
  readonly type: string | null;
  readonly path: readonly (string | number)[] | null;
}

export interface GraphQLResponse<T> {
  readonly data: T;
  /** Errors that came with the data, for the caller to judge. */
  readonly errors: readonly GraphQLErrorItem[];
  readonly rateLimit: RateLimitInfo;
}

export type GraphQLVariables = Readonly<Record<string, unknown>>;

export interface GraphQLRequestOptions {
  readonly signal?: AbortSignal;
}

export type GraphQLResult<T> = Result<GraphQLResponse<T>, GitHubApiError>;

export interface GraphQLClient {
  readonly endpoint: string;
  /** Sends `document` with `variables` (never splice values into the document) and checks `data`. */
  readonly query: <T>(
    document: string,
    variables: GraphQLVariables,
    schema: z.ZodType<T>,
    options?: GraphQLRequestOptions,
  ) => Promise<GraphQLResult<T>>;
}

interface Context {
  readonly token: string;
  readonly endpoint: string;
  readonly fetch: typeof fetch;
  readonly clock: Clock;
  readonly timeoutMs: number;
  readonly maxBodyChars: number;
}

const errorItemSchema = z.object({
  type: z.string().max(100).optional(),
  path: z
    .array(z.union([z.string().max(200), z.number().int()]))
    .max(50)
    .optional(),
});

const envelopeSchema = z.object({
  data: z.unknown().optional(),
  errors: z.array(errorItemSchema).max(1000).optional(),
});

const errorBodySchema = z.object({
  message: z.string().optional(),
  errors: z.array(z.object({ message: z.string().optional() })).optional(),
});

function requestInit(context: Context, body: string, signal: AbortSignal): RequestInit {
  return {
    method: 'POST',
    headers: {
      Accept: GITHUB_JSON,
      Authorization: `Bearer ${context.token}`,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': GITHUB_API_VERSION,
    },
    body,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal,
  };
}

async function post(
  context: Context,
  body: string,
  callerSignal: AbortSignal | undefined,
): Promise<Result<Response, GitHubNetworkError>> {
  const timeout = AbortSignal.timeout(context.timeoutMs);
  const signal = callerSignal === undefined ? timeout : AbortSignal.any([callerSignal, timeout]);
  try {
    return ok(await context.fetch(context.endpoint, requestInit(context, body, signal)));
  } catch {
    return err(new GitHubNetworkError(callerSignal?.aborted === true));
  }
}

async function readMessage(response: Response, max: number): Promise<string | null> {
  try {
    const text = await readCappedText(response, max);
    if (text === null) {
      return null;
    }
    const parsed = errorBodySchema.safeParse(JSON.parse(text));
    return parsed.success
      ? (parsed.data.message ?? parsed.data.errors?.[0]?.message ?? null)
      : null;
  } catch {
    return null;
  }
}

function rateLimitError(headers: Headers, now: number): GitHubRateLimitError {
  const reset = readRateLimit(headers).resetAt ?? now + PRIMARY_FALLBACK_WAIT_MS;
  return new GitHubRateLimitError(Math.min(reset, now + MAX_RESET_WAIT_MS));
}

async function toFailure(response: Response, now: number, max: number): Promise<GitHubApiError> {
  const { status, headers } = response;
  if (status === 401) {
    return new GitHubAuthError();
  }
  const limit = classifyLimit(status, headers, await readMessage(response, max));
  if (limit === 'primary') {
    return rateLimitError(headers, now);
  }
  if (limit === 'secondary') {
    return new GitHubSecondaryRateLimitError(secondaryBackoffMs(0, retryAfterMs(headers, now)), 1);
  }
  return new GitHubHttpError(status);
}

/** The body as JSON, refused once it is larger than `max` bytes (declared or read, LOW-3). */
async function readJson(response: Response, max: number): Promise<Result<unknown, GitHubApiError>> {
  let text: string | null;
  try {
    text = await readCappedText(response, max);
  } catch {
    return err(new GitHubNetworkError(false));
  }
  if (text === null) {
    return err(new GitHubValidationError(['(size)']));
  }
  try {
    return ok(JSON.parse(text));
  } catch {
    return err(new GitHubValidationError(['(body)']));
  }
}

function readAnswer<T>(
  value: unknown,
  schema: z.ZodType<T>,
  headers: Headers,
  now: number,
): GraphQLResult<T> {
  const envelope = envelopeSchema.safeParse(value);
  if (!envelope.success) {
    return err(new GitHubValidationError(['(envelope)']));
  }
  const errors = envelope.data.errors ?? [];
  if (errors.some((error) => error.type === 'RATE_LIMITED')) {
    return err(rateLimitError(headers, now));
  }
  const { data } = envelope.data;
  if (data === null || data === undefined) {
    return err(
      new GitHubGraphQLError([...new Set(errors.map((error) => error.type ?? 'UNKNOWN'))]),
    );
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return err(new GitHubValidationError(issuePaths(parsed.error)));
  }
  const items = errors.map((error) => ({ type: error.type ?? null, path: error.path ?? null }));
  return ok({ data: parsed.data, errors: items, rateLimit: readRateLimit(headers) });
}

async function query<T>(
  context: Context,
  document: string,
  variables: GraphQLVariables,
  schema: z.ZodType<T>,
  options: GraphQLRequestOptions = {},
): Promise<GraphQLResult<T>> {
  const sent = await post(context, JSON.stringify({ query: document, variables }), options.signal);
  if (!sent.success) {
    return sent;
  }
  const response = sent.data;
  const now = context.clock.now();
  if (!response.ok) {
    return err(await toFailure(response, now, context.maxBodyChars));
  }
  const body = await readJson(response, context.maxBodyChars);
  return body.success ? readAnswer(body.data, schema, response.headers, now) : body;
}

export function createGraphQLClient(options: GraphQLClientOptions): GraphQLClient {
  const baseUrl =
    options.baseUrl === undefined ? configuredApiBase() : resolveApiBase(options.baseUrl);
  const context: Context = {
    token: options.token,
    endpoint: `${baseUrl}${GRAPHQL_PATH}`,
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    clock: options.clock ?? systemClock,
    timeoutMs: options.timeoutMs ?? DEFAULT_GRAPHQL_TIMEOUT_MS,
    maxBodyChars: options.maxBodyChars ?? MAX_GRAPHQL_BODY_CHARS,
  };
  return {
    endpoint: context.endpoint,
    query: (document, variables, schema, requestOptions) =>
      query(context, document, variables, schema, requestOptions),
  };
}
