// Shared helper for the Phase 0 spikes (throwaway code, never shipped).
// Safety model:
// - Tokens come only from environment variables (by name) and are never printed or saved.
// - The default mode is --dry-run: the plan is printed and no request is sent.
// - --confirm enables requests. Mutations are refused in any other mode, even
//   when a script enables read-only requests (cleanup --preview).
// - The Authorization header is built per request and never returned or logged;
//   every printed line and saved file also passes through redact().
// - Results are written to spikes/out/<id>.json (ignored by git).

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { TokenEnvName } from './core.ts';
import {
  dig, isRecord, messageOf, out, redact, sequential, SpikeError, TEST_REPO_ENV, TOKEN_ENV_NAMES, UsageError,
} from './core.ts';

export * from './core.ts';

export const API_VERSION = '2026-03-10';
const API_HOST = 'api.github.com';
const ALLOWED_HOSTS: readonly string[] = [API_HOST, 'gist.githubusercontent.com'];
const OUT_DIR = path.resolve(import.meta.dirname, '..', 'out');
const DEFAULT_TIMEOUT_MS = 30_000;
const USER_AGENT = 'repo-organizer-spikes';

export type Mode = 'dry-run' | 'confirm';
export type Access = { readonly network: boolean; readonly mode: Mode };

// ---------- CLI flags ----------

export type FlagSpec = Readonly<Record<string, { readonly type: 'boolean' | 'string' }>>;
export type CliArgs = {
  readonly mode: Mode;
  readonly help: boolean;
  readonly flags: Readonly<Record<string, boolean>>;
  readonly values: Readonly<Record<string, string>>;
};

const BASE_FLAGS: FlagSpec = {
  'dry-run': { type: 'boolean' },
  confirm: { type: 'boolean' },
  help: { type: 'boolean' },
};

function parseFlags(argv: readonly string[], options: FlagSpec): Readonly<Record<string, unknown>> {
  try {
    const { values } = parseArgs({ args: [...argv], options: { ...options }, strict: true, allowPositionals: false });
    return { ...values };
  } catch (error) {
    throw new UsageError(`${messageOf(error)} (use --help to list the flags)`);
  }
}

export function parseCli(argv: readonly string[], extra: FlagSpec = {}): CliArgs {
  const parsed = parseFlags(argv, { ...BASE_FLAGS, ...extra });
  if (parsed['dry-run'] === true && parsed.confirm === true) {
    throw new UsageError('Use either --dry-run or --confirm, not both.');
  }
  const entries = Object.entries(parsed);
  return {
    mode: parsed.confirm === true ? 'confirm' : 'dry-run',
    help: parsed.help === true,
    flags: Object.fromEntries(entries.filter(([, value]) => typeof value === 'boolean')) as Record<string, boolean>,
    values: Object.fromEntries(entries.filter(([, value]) => typeof value === 'string')) as Record<string, string>,
  };
}

function isTokenEnvName(value: string): value is TokenEnvName {
  return (TOKEN_ENV_NAMES as readonly string[]).includes(value);
}

// Reads a flag that names a token variable, for example --lists-token SPIKE_TOKEN_CLASSIC_USER.
export function tokenFlag(args: CliArgs, flag: string, fallback: TokenEnvName): TokenEnvName {
  const value = args.values[flag] ?? fallback;
  if (!isTokenEnvName(value)) {
    throw new UsageError(`--${flag} must name one of: ${TOKEN_ENV_NAMES.join(', ')}`);
  }
  return value;
}

// ---------- environment ----------

const TOKEN_FORMAT = /^[\x21-\x7e]{20,255}$/;
const REPO_FORMAT = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;

function scriptPath(): string {
  const relative = path.relative(process.cwd(), process.argv[1] ?? 'spikes/<file>.ts');
  return relative.split(path.sep).join('/');
}

function missingEnvMessage(missing: readonly string[]): string {
  return [
    `Missing environment variable(s): ${missing.join(', ')}.`,
    'Copy .env.example to .env, fill in the values (never commit .env), then run:',
    `  node --env-file=.env ${scriptPath()} --dry-run`,
  ].join('\n');
}

// Validates presence and format only. Values are never echoed.
export function checkEnv(names: readonly string[]): void {
  const missing = names.filter((name) => (process.env[name] ?? '').trim() === '');
  if (missing.length > 0) {
    throw new SpikeError(missingEnvMessage(missing));
  }
  const invalid = names.filter((name) => {
    const value = (process.env[name] ?? '').trim();
    return name === TEST_REPO_ENV ? !REPO_FORMAT.test(value) : !TOKEN_FORMAT.test(value);
  });
  if (invalid.length > 0) {
    throw new SpikeError(`Invalid value format in: ${invalid.join(', ')} (values are not shown).`);
  }
}

export type RepoRef = { readonly owner: string; readonly name: string; readonly fullName: string };

export function readTestRepo(): RepoRef {
  const fullName = (process.env[TEST_REPO_ENV] ?? '').trim();
  if (!REPO_FORMAT.test(fullName)) {
    throw new SpikeError(`${TEST_REPO_ENV} must look like owner/name.`);
  }
  const [owner = '', name = ''] = fullName.split('/');
  return { owner, name, fullName };
}

function readToken(envName: TokenEnvName): string {
  const value = (process.env[envName] ?? '').trim();
  if (value === '') {
    throw new SpikeError(missingEnvMessage([envName]));
  }
  return value;
}

// ---------- HTTP client (REST + GraphQL) ----------

export type HttpResult = {
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
};
export type GqlError = { readonly type: string; readonly message: string };
export type GqlResult = HttpResult & { readonly data: unknown; readonly errors: readonly GqlError[] };

export type RestOptions = {
  readonly body?: unknown;
  readonly accept?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly responseType?: 'json' | 'text';
  readonly timeoutMs?: number;
};

export type Client = {
  readonly envName: TokenEnvName | null;
  readonly rest: (method: string, target: string, options?: RestOptions) => Promise<HttpResult>;
  readonly graphql: (query: string, variables?: Readonly<Record<string, unknown>>) => Promise<GqlResult>;
};

// Response headers worth keeping. Request headers are never returned.
const KEPT_HEADERS: readonly string[] = [
  'etag',
  'link',
  'retry-after',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-used',
  'x-ratelimit-reset',
  'x-ratelimit-resource',
  'x-accepted-github-permissions',
  'x-oauth-scopes',
  'x-accepted-oauth-scopes',
  'x-github-api-version-selected',
];

type Call = { readonly method: string; readonly target: string; readonly isMutation: boolean };

// Error text keeps the path of fixed relative targets only. Absolute URLs (next-page
// links, gist raw_url) are reduced to their host: their paths can name the account.
function targetLabel(target: string): string {
  if (target.startsWith('/')) return target.split('?')[0] ?? target;
  try {
    return new URL(target).host;
  } catch {
    return 'an invalid URL';
  }
}

function assertAllowed(access: Access, call: Call): void {
  if (!access.network) {
    throw new SpikeError(`Network is disabled in this mode; refused ${call.method} ${targetLabel(call.target)}.`);
  }
  if (call.isMutation && access.mode !== 'confirm') {
    throw new SpikeError(`Refused to send a mutation without --confirm (${call.method} ${targetLabel(call.target)}).`);
  }
}

function resolveTarget(target: string): URL {
  const url = target.startsWith('/') ? new URL(target, `https://${API_HOST}`) : new URL(target);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.includes(url.host)) {
    throw new SpikeError(`Refused ${url.protocol}//${url.host}: only https to ${ALLOWED_HOSTS.join(' or ')} is allowed.`);
  }
  return url;
}

function buildHeaders(envName: TokenEnvName | null, url: URL, options: RestOptions): Record<string, string> {
  const base: Record<string, string> = {
    Accept: options.accept ?? 'application/vnd.github+json',
    'User-Agent': USER_AGENT,
    'X-GitHub-Api-Version': API_VERSION,
    ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers ?? {}),
  };
  // The token is only ever sent to api.github.com.
  return envName !== null && url.host === API_HOST ? { ...base, Authorization: `Bearer ${readToken(envName)}` } : base;
}

// fetch() reports most failures as "fetch failed" with the reason in error.cause.
// Any URL in the text is dropped, so no path (which can name the account) is kept.
function failureReason(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : '';
  return `${messageOf(error)}${cause}`.replace(/https?:\/\/\S+/g, '<url>');
}

// The only network call site of the spikes. Redirects are refused (redirect: 'error'),
// so a 3xx answer can never carry a request to a host outside ALLOWED_HOSTS.
async function send(url: URL, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new SpikeError(`Request to ${url.host} failed: ${failureReason(error)}`);
  }
}

async function readBody(res: Response, type: 'json' | 'text'): Promise<unknown> {
  try {
    const text = await res.text();
    if (type === 'text' || text === '') return text;
    return JSON.parse(text) as unknown;
  } catch (error) {
    return `unreadable body: ${messageOf(error)}`;
  }
}

function keptHeaders(headers: Headers): Readonly<Record<string, string>> {
  return Object.fromEntries(
    KEPT_HEADERS.flatMap((name) => {
      const value = headers.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );
}

async function request(envName: TokenEnvName | null, access: Access, call: Call, options: RestOptions): Promise<HttpResult> {
  assertAllowed(access, call);
  const url = resolveTarget(call.target);
  const init: RequestInit = {
    method: call.method,
    headers: buildHeaders(envName, url, options),
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  };
  const res = await send(url, init, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const body = await readBody(res, options.responseType ?? 'json');
  return { status: res.status, ok: res.ok, headers: keptHeaders(res.headers), body };
}

function toGqlResult(res: HttpResult): GqlResult {
  const body = isRecord(res.body) ? res.body : {};
  const errors = Array.isArray(body.errors)
    ? body.errors.map((item: unknown) => ({
        type: String(dig(item, 'type') ?? 'UNKNOWN'),
        message: String(dig(item, 'message') ?? '').slice(0, 300),
      }))
    : [];
  return { ...res, data: body.data ?? null, errors, ok: res.ok && errors.length === 0 };
}

// Conservative: any document that mentions "mutation" is treated as one.
const isGraphqlMutation = (query: string): boolean => /\bmutation\b/i.test(query);

// envName null gives an anonymous client (no Authorization header at all).
export function createClient(envName: TokenEnvName | null, access: Access): Client {
  const rest = (method: string, target: string, options: RestOptions = {}): Promise<HttpResult> => {
    const upper = method.toUpperCase();
    const isMutation = upper !== 'GET' && upper !== 'HEAD';
    return request(envName, access, { method: upper, target, isMutation }, options);
  };
  const graphql = async (query: string, variables: Readonly<Record<string, unknown>> = {}): Promise<GqlResult> => {
    const call = { method: 'POST', target: '/graphql', isMutation: isGraphqlMutation(query) };
    return toGqlResult(await request(envName, access, call, { body: { query, variables } }));
  };
  return { envName, rest, graphql };
}

// ---------- one account for every token (LOW-9) ----------

const VIEWER_ID = 'query { viewer { id } }';

async function viewerId(client: Client): Promise<string | null> {
  try {
    const res = await client.graphql(VIEWER_ID);
    const id = dig(res.data, 'viewer', 'id');
    return res.ok && typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

// Read only. Compares the viewer id of every token; the ids are never printed or saved.
// Different accounts always stop. strict (mutating spikes) also stops when an id cannot
// be read; otherwise that is only reported.
export async function requireSameAccount(clients: readonly Client[], strict: boolean): Promise<void> {
  const unique = clients.filter((client, index) => clients.findIndex((other) => other.envName === client.envName) === index);
  const ids = await sequential(unique, viewerId);
  const known = new Set(ids.filter((id): id is string => id !== null));
  const unknown = unique.filter((_, index) => ids[index] === null).map((client) => client.envName ?? 'anonymous');
  if (known.size > 1) {
    throw new SpikeError('The tokens belong to different GitHub accounts (ids are not shown). Use tokens of one account. Nothing was changed.');
  }
  if (unknown.length > 0 && strict) {
    throw new SpikeError(`Could not read the account of ${unknown.join(', ')}, so the tokens may belong to different accounts. Nothing was changed.`);
  }
  out(unknown.length === 0
    ? `Account check: all ${unique.length} tokens belong to the same account.`
    : `Account check: could not confirm the account of ${unknown.join(', ')}; continuing (read only).`);
}

export function describeFailure(res: HttpResult | GqlResult): string {
  const errors = 'errors' in res ? res.errors : [];
  const first = errors[0];
  if (first !== undefined) return `HTTP ${res.status}, ${first.type}: ${first.message}`;
  const message = dig(res.body, 'message');
  return typeof message === 'string' ? `HTTP ${res.status}: ${message.slice(0, 300)}` : `HTTP ${res.status}`;
}

// ---------- pagination ----------

export function linkUrl(link: string | undefined, rel: string): string | null {
  if (link === undefined) return null;
  const match = link
    .split(',')
    .map((part) => /^\s*<([^>]+)>\s*;\s*rel="([^"]+)"/.exec(part))
    .find((found) => found !== null && found[2] === rel);
  return match?.[1] ?? null;
}

export function lastPageNumber(link: string | undefined): number | null {
  const url = linkUrl(link, 'last');
  if (url === null) return null;
  const page = Number(new URL(url).searchParams.get('page'));
  return Number.isInteger(page) && page > 0 ? page : null;
}

// Follows Link rel="next" for GET requests, at most maxPages pages.
export async function collectPages(
  client: Client,
  target: string,
  options: RestOptions,
  maxPages: number,
  done: readonly HttpResult[] = [],
): Promise<readonly HttpResult[]> {
  const res = await client.rest('GET', target, options);
  const pages = [...done, res];
  const next = res.ok ? linkUrl(res.headers.link, 'next') : null;
  return next === null || pages.length >= maxPages ? pages : collectPages(client, next, options, maxPages, pages);
}

export const pageItems = (pages: readonly HttpResult[]): readonly unknown[] =>
  pages.flatMap((page) => (Array.isArray(page.body) ? (page.body as readonly unknown[]) : []));

// True when the last collected page still points to a next page (the cap was hit).
export const pagesTruncated = (pages: readonly HttpResult[]): boolean =>
  linkUrl(pages.at(-1)?.headers.link, 'next') !== null;

// ---------- results ----------

export async function writeOut(id: string, data: unknown): Promise<string> {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) {
    throw new SpikeError(`Invalid output id: ${id}`);
  }
  const file = path.join(OUT_DIR, `${id}.json`);
  try {
    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(file, `${redact(JSON.stringify(data, null, 2))}\n`, 'utf8');
    return path.relative(process.cwd(), file).split(path.sep).join('/');
  } catch (error) {
    throw new SpikeError(`Could not write the result file ${id}.json: ${messageOf(error)}`);
  }
}
