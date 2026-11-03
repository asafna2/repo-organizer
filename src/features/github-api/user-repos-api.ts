import type { GitHubRepoFields } from '@/shared/db/types';
import type { Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import type { PageRequestOptions, RepoPage } from './repo-page';

export type RepoVisibility = 'all' | 'public' | 'private';

export interface UserReposQuery {
  readonly visibility?: RepoVisibility;
  readonly perPage?: number;
}

export function userReposPath(query: UserReposQuery = {}): string {
  return `not implemented: ${typeof query}`;
}

export const USER_REPOS_FIRST_PAGE = userReposPath();

export function fetchUserReposPage(
  client: GitHubClient,
  pageUrl: string = USER_REPOS_FIRST_PAGE,
  options: PageRequestOptions = {},
): Promise<Result<RepoPage<GitHubRepoFields>, GitHubApiError>> {
  throw new Error(`not implemented: ${client.baseUrl} ${pageUrl} ${typeof options}`);
}
