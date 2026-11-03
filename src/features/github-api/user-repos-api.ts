// The owned corpus (PRD 3.5, 6.2): `GET /user/repos?affiliation=owner&visibility=all`. GitHub
// answers 422 when `type` is combined with `affiliation` or `visibility` (GNF Q6), so the query
// type has no `type` at all. Private repositories appear only if the token can read them (G4).
import type { GitHubRepoFields } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import { map, type Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import { signalOnly, toRepoPage, type PageRequestOptions, type RepoPage } from './repo-page';
import { repoFieldsSchema, restListSchema, restRepoIdSchema } from './schemas';

export type RepoVisibility = 'all' | 'public' | 'private';

export interface UserReposQuery {
  readonly visibility?: RepoVisibility;
  /** 1 to 100; 100 by default. */
  readonly perPage?: number;
}

export function userReposPath(query: UserReposQuery = {}): string {
  const perPage = Math.min(100, Math.max(1, Math.trunc(query.perPage ?? 100)));
  const params = new URLSearchParams([
    ['affiliation', 'owner'],
    ['visibility', query.visibility ?? 'all'],
    // Oldest first, not `pushed` (PRD 3.5): a push during a walk would move a repository to a page
    // the walk has already read, and reconcile would remove it. New repositories go to the end.
    ['sort', 'created'],
    ['direction', 'asc'],
    ['per_page', String(perPage)],
  ]);
  // Gate G6 interim default (spike not run yet): no `since`; every run reconciles all owned repos.
  return `/user/repos?${params.toString()}`;
}

/** Owned repositories of every visibility, oldest first, 100 per page. */
export const USER_REPOS_FIRST_PAGE = userReposPath();

/** One page of owned repositories: USER_REPOS_FIRST_PAGE, or a `nextUrl` from an earlier page. */
export async function fetchUserReposPage(
  client: GitHubClient,
  pageUrl: string = USER_REPOS_FIRST_PAGE,
  options: PageRequestOptions = {},
): Promise<Result<RepoPage<GitHubRepoFields>, GitHubApiError>> {
  const response = await client.getJson(pageUrl, restListSchema, signalOnly(options));
  return map(response, (page) =>
    toRepoPage(
      page,
      { item: repoFieldsSchema, id: restRepoIdSchema },
      options.logger ?? logger,
      'owned',
    ),
  );
}
