import type { Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import type { PageRequestOptions, RepoPage } from './repo-page';
import type { StarredRepo } from './schemas';

export const STAR_JSON = 'application/vnd.github.star+json';
export const STARRED_FIRST_PAGE = '/user/starred?sort=created&direction=desc&per_page=100';

export function fetchStarredPage(
  client: GitHubClient,
  pageUrl: string = STARRED_FIRST_PAGE,
  options: PageRequestOptions = {},
): Promise<Result<RepoPage<StarredRepo>, GitHubApiError>> {
  throw new Error(`not implemented: ${client.baseUrl} ${pageUrl} ${typeof options}`);
}

export function isRepoStarred(
  client: GitHubClient,
  fullName: string,
  options: PageRequestOptions = {},
): Promise<Result<boolean, GitHubApiError>> {
  throw new Error(`not implemented: ${client.baseUrl} ${fullName} ${typeof options}`);
}
