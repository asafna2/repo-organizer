// The repositories of an owner page (T7.21, FR-19, PRD 3.5, A40): from the API, never from the
// DOM. `GET /users/{owner}` gives the type; an organization then lists its public repositories
// (`GET /orgs/{org}/repos?type=public`), a user the repositories it owns
// (`GET /users/{user}/repos?type=owner`), sorted by name, 100 per page. A page is asked by
// number and never by a URL from the page, and the Link header tells whether another follows.
// The login passes GitHub's rule before any request and is encoded into the path. Every item
// passes Zod on its own: a bad one is skipped and counted, and so is any repository of another
// owner. Each call asks one page, so the content script pages through the list (PRD 3.2).
import { z } from 'zod';
import { isGitHubLogin } from '@/features/inject/page-detect';
import type { GitHubRepoFields } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import { toRepoPage } from './repo-page';
import { repoFieldsSchema, restListSchema, restRepoIdSchema } from './schemas';

export type OwnerType = 'User' | 'Organization';

export interface Owner {
  readonly login: string;
  readonly type: OwnerType;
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

const ownerSchema = z.object({
  login: z.string().min(1).max(39),
  type: z.enum(['User', 'Organization']),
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

async function fetchOwner(
  client: GitHubClient,
  login: string,
): Promise<Result<Owner, GitHubApiError>> {
  const answer = await client.getJson(`/users/${encodeURIComponent(login)}`, ownerSchema);
  return answer.success ? ok(answer.data.data) : answer;
}

export interface OwnerRepos {
  readonly owner: Owner;
  /** The asked repositories that the owner lists, by id. */
  readonly repos: ReadonlyMap<number, GitHubRepoFields>;
}

/** T7.23 stub: specified by owner-repos-api.test.ts. */
export const collectOwnerRepos: (
  client: GitHubClient,
  login: string,
  ids: ReadonlySet<number>,
) => Promise<Result<OwnerRepos, GitHubApiError>> = () =>
  Promise.resolve(err(new GitHubValidationError(['stub'])));

/** One page (1 to 50) of the public repositories of the owner `login`. */
export async function listOwnerRepos(
  client: GitHubClient,
  login: string,
  page: number,
): Promise<Result<OwnerReposPage, GitHubApiError>> {
  if (!isGitHubLogin(login)) {
    return err(new GitHubValidationError(['login']));
  }
  if (!Number.isInteger(page) || page < 1 || page > OWNER_PAGES_MAX) {
    return err(new GitHubValidationError(['page']));
  }
  const owner = await fetchOwner(client, login);
  if (!owner.success) {
    return owner;
  }
  const answer = await client.getJson(ownerReposPath(owner.data, page), restListSchema);
  if (!answer.success) {
    return answer;
  }
  const schemas = { item: repoFieldsSchema, id: restRepoIdSchema };
  const parsed = toRepoPage(answer.data, schemas, logger, 'owner');
  const own = parsed.items.filter(
    (item) => item.ownerLogin.toLowerCase() === owner.data.login.toLowerCase(),
  );
  return ok({
    owner: owner.data,
    items: own,
    invalid: parsed.invalid.length + parsed.items.length - own.length,
    hasNext: answer.data.nextUrl !== null,
  });
}
