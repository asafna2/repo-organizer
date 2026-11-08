// The repositories of an owner page (T7.21, FR-19, PRD 3.5, A40): from the API, never from the
// DOM. `GET /users/{owner}` gives the type; an organization then lists its public repositories
// (`GET /orgs/{org}/repos?type=public`), a user the repositories it owns
// (`GET /users/{user}/repos?type=owner`), sorted by name, 100 per page. A page is asked by
// number and never by a URL from the page, and the Link header tells whether another follows.
// The login passes GitHub's rule before any request and is encoded into the path. Every item
// passes Zod on its own: a bad one is skipped and counted, and so is any repository of another
// owner. Each call asks one page, so the content script pages through the list (PRD 3.2). An
// import (T7.23) checks its chosen repositories with `collectOwnerRepos`: one type request, then
// pages until every chosen one is found.
import { z } from 'zod';
import { isGitHubLogin } from '@/features/inject/page-detect';
import type { GitHubRepoFields } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { GitHubHttpError, GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import { toRepoPage } from './repo-page';
import { repoFieldsSchema, restListSchema, restRepoIdSchema } from './schemas';

export type OwnerType = 'User' | 'Organization';

export interface Owner {
  readonly login: string;
  readonly type: OwnerType;
  /** Round 3, D56: `public_repos`, the "M" of an owner page's "N of M"; missing if not sent. */
  readonly publicRepos?: number;
}

export interface OwnerReposPage {
  readonly owner: Owner;
  readonly items: readonly GitHubRepoFields[];
  /** Items that failed validation and were skipped. */
  readonly invalid: number;
  readonly hasNext: boolean;
}

/** At most 5,000 repositories: well past any owner page the picker serves (500 rows). */
export const OWNER_PAGES_MAX = 50;

/**
 * The type of each owner asked lately, by login without case (security review M3). Security review
 * LOW-1 (round 3): and the failure of a login GitHub does not know (404) or answered for another
 * owner (validation), kept as long, so a page cannot make each look at it cost a request.
 */
export interface OwnerTypeCache {
  readonly get: (login: string) => Owner | undefined;
  readonly put: (owner: Owner) => void;
  readonly failure: (login: string) => GitHubApiError | undefined;
  readonly fail: (login: string, error: GitHubApiError) => void;
}

export interface OwnerTypeCacheOptions {
  readonly clock?: Clock;
  readonly ttlMs?: number;
  readonly max?: number;
}

/** An hour: an owner rarely turns from a user into an organization or back. */
export const OWNER_TYPE_TTL_MS = 60 * 60_000;
const OWNER_TYPE_MAX = 100;

interface CachedOwner {
  readonly owner: Owner | null;
  readonly error: GitHubApiError | null;
  readonly at: number;
}

/** In memory only: a stopped worker asks again, which costs one request. */
export function createOwnerTypeCache(options: OwnerTypeCacheOptions = {}): OwnerTypeCache {
  const clock = options.clock ?? systemClock;
  const ttlMs = options.ttlMs ?? OWNER_TYPE_TTL_MS;
  const max = options.max ?? OWNER_TYPE_MAX;
  let entries: ReadonlyMap<string, CachedOwner> = new Map();
  const fresh = (login: string): CachedOwner | undefined => {
    const entry = entries.get(login.toLowerCase());
    return entry !== undefined && clock.now() - entry.at <= ttlMs ? entry : undefined;
  };
  const keep = (login: string, entry: Omit<CachedOwner, 'at'>): void => {
    const key = login.toLowerCase();
    const others = [...entries].filter(([known]) => known !== key);
    entries = new Map([...others, [key, { ...entry, at: clock.now() }] as const].slice(-max));
  };
  return {
    get: (login) => fresh(login)?.owner ?? undefined,
    put: (owner) => {
      keep(owner.login, { owner, error: null });
    },
    failure: (login) => fresh(login)?.error ?? undefined,
    fail: (login, error) => {
      keep(login, { owner: null, error });
    },
  };
}

/** LOW-1: a login GitHub does not know, or answered for another owner, is kept as a failure. */
function isLastingFailure(error: GitHubApiError): boolean {
  return (
    (error instanceof GitHubHttpError && error.status === 404) ||
    error instanceof GitHubValidationError
  );
}

const ownerSchema = z.object({
  login: z.string().min(1).max(39),
  type: z.enum(['User', 'Organization']),
  public_repos: z.number().int().nonnegative().max(10_000_000).optional(),
});

export function ownerReposPath(owner: Owner, page: number): string {
  const login = encodeURIComponent(owner.login);
  const params = new URLSearchParams([
    ['type', owner.type === 'Organization' ? 'public' : 'owner'],
    ['sort', 'full_name'],
    ['direction', 'asc'],
    ['per_page', '100'],
    ['page', String(page)],
  ]);
  const base = owner.type === 'Organization' ? `/orgs/${login}/repos` : `/users/${login}/repos`;
  return `${base}?${params.toString()}`;
}

/**
 * The owner `login` with its type (and, round 3, its public repository count), from the cache or
 * from `GET /users/{owner}`. Security review L6: the list request is built from the login GitHub
 * answers, so it must pass GitHub's login rule and name the asked owner (ignoring case); GitHub's
 * spelling is kept for the folder name.
 */
export async function fetchOwner(
  client: GitHubClient,
  login: string,
  cache: OwnerTypeCache | undefined,
): Promise<Result<Owner, GitHubApiError>> {
  const cached = cache?.get(login);
  if (cached !== undefined) {
    return ok(cached);
  }
  const failed = cache?.failure(login);
  if (failed !== undefined) {
    return err(failed);
  }
  if (!isGitHubLogin(login)) {
    return err(new GitHubValidationError(['login']));
  }
  const answer = await client.getJson(`/users/${encodeURIComponent(login)}`, ownerSchema);
  if (!answer.success) {
    if (isLastingFailure(answer.error)) {
      cache?.fail(login, answer.error);
    }
    return answer;
  }
  const { login: named, type, public_repos: publicRepos } = answer.data.data;
  if (!isGitHubLogin(named) || named.toLowerCase() !== login.toLowerCase()) {
    const refused = new GitHubValidationError(['login']);
    cache?.fail(login, refused);
    return err(refused);
  }
  const owner: Owner = {
    login: named,
    type,
    ...(publicRepos === undefined ? {} : { publicRepos }),
  };
  cache?.put(owner);
  return ok(owner);
}

export interface OwnerRepos {
  readonly owner: Owner;
  /** The asked repositories that the owner lists, by id. */
  readonly repos: ReadonlyMap<number, GitHubRepoFields>;
}

/** One page of the owner's listing: its own valid items, the rest counted as invalid. */
async function fetchOwnerPage(
  client: GitHubClient,
  owner: Owner,
  page: number,
): Promise<Result<OwnerReposPage, GitHubApiError>> {
  const answer = await client.getJson(ownerReposPath(owner, page), restListSchema);
  if (!answer.success) {
    return answer;
  }
  const schemas = { item: repoFieldsSchema, id: restRepoIdSchema };
  const parsed = toRepoPage(answer.data, schemas, logger, 'owner');
  const own = parsed.items.filter(
    (item) => item.ownerLogin.toLowerCase() === owner.login.toLowerCase(),
  );
  return ok({
    owner,
    items: own,
    invalid: parsed.invalid.length + parsed.items.length - own.length,
    hasNext: answer.data.nextUrl !== null,
  });
}

/** One page (1 to 50) of the public repositories of the owner `login`. */
export async function listOwnerRepos(
  client: GitHubClient,
  login: string,
  page: number,
  cache?: OwnerTypeCache,
): Promise<Result<OwnerReposPage, GitHubApiError>> {
  if (!isGitHubLogin(login)) {
    return err(new GitHubValidationError(['login']));
  }
  if (!Number.isInteger(page) || page < 1 || page > OWNER_PAGES_MAX) {
    return err(new GitHubValidationError(['page']));
  }
  const owner = await fetchOwner(client, login, cache);
  return owner.success ? fetchOwnerPage(client, owner.data, page) : owner;
}

/**
 * T7.23: the repositories among `ids` that the owner `login` lists, with the owner. The type is
 * asked once, then pages are read until every id is found or the listing ends (50 pages at most).
 */
export async function collectOwnerRepos(
  client: GitHubClient,
  login: string,
  ids: ReadonlySet<number>,
  cache?: OwnerTypeCache,
): Promise<Result<OwnerRepos, GitHubApiError>> {
  if (!isGitHubLogin(login)) {
    return err(new GitHubValidationError(['login']));
  }
  const owner = await fetchOwner(client, login, cache);
  if (!owner.success) {
    return owner;
  }
  let repos: ReadonlyMap<number, GitHubRepoFields> = new Map();
  for (let page = 1; page <= OWNER_PAGES_MAX && repos.size < ids.size; page += 1) {
    const listed = await fetchOwnerPage(client, owner.data, page);
    if (!listed.success) {
      return listed;
    }
    const wanted = listed.data.items.filter((item) => ids.has(item.id));
    repos = new Map([...repos, ...wanted.map((item) => [item.id, item] as const)]);
    if (!listed.data.hasNext) {
      break;
    }
  }
  return ok({ owner: owner.data, repos });
}
