// The starred corpus (PRD 3.5, 6.2): `GET /user/starred` with the star+json media type, so each
// item carries `starred_at`. The corpus sync walks the pages from STARRED_FIRST_PAGE through
// Link `rel="next"` and stores `nextUrl` as its checkpoint.
import { logger } from '@/shared/logger';
import { err, map, type Result } from '@/shared/result';
import { GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import { splitRepoFullName } from './repo-name';
import { signalOnly, toRepoPage, type PageRequestOptions, type RepoPage } from './repo-page';
import {
  restListSchema,
  restStarredIdSchema,
  starredRepoSchema,
  type StarredRepo,
} from './schemas';

export const STAR_JSON = 'application/vnd.github.star+json';

/** Newest stars first, 100 per page. */
export const STARRED_FIRST_PAGE = '/user/starred?sort=created&direction=desc&per_page=100';

const FULL_NAME = /^([^/\s]+)\/([^/\s]+)$/;

/** One page of stars: STARRED_FIRST_PAGE, or a `nextUrl` from an earlier page or checkpoint. */
export async function fetchStarredPage(
  client: GitHubClient,
  pageUrl: string = STARRED_FIRST_PAGE,
  options: PageRequestOptions = {},
): Promise<Result<RepoPage<StarredRepo>, GitHubApiError>> {
  // Gate G6 interim default (spike not run yet): no If-None-Match on page 1.
  const response = await client.getJson(pageUrl, restListSchema, {
    accept: STAR_JSON,
    ...signalOnly(options),
  });
  return map(response, (page) =>
    toRepoPage(
      page,
      { item: starredRepoSchema, id: restStarredIdSchema },
      options.logger ?? logger,
      'starred',
    ),
  );
}

/**
 * Whether the user still stars `owner/name`: 204 yes, 404 no. Reconcile uses it to confirm up to
 * 20 suspected removals per run (PRD 3.5).
 */
export async function isRepoStarred(
  client: GitHubClient,
  fullName: string,
  options: PageRequestOptions = {},
): Promise<Result<boolean, GitHubApiError>> {
  const [, owner, name] = FULL_NAME.exec(fullName) ?? [];
  if (owner === undefined || name === undefined) {
    return err(new GitHubValidationError(['fullName']));
  }
  const path = `/user/starred/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const response = await client.getStatus(path, [204, 404], signalOnly(options));
  return map(response, (answer) => answer.data === 204);
}

/**
 * Stars `owner/name` for the user (T3.25): `PUT /user/starred/{owner}/{repo}` with no body,
 * answered by 204. It needs the optional Starring write permission; a refusal is a typed error.
 * Review L3: a write sends only a name that follows GitHub's rules (never `.` or `..`).
 */
export async function starRepo(
  client: GitHubClient,
  fullName: string,
  options: PageRequestOptions = {},
): Promise<Result<void, GitHubApiError>> {
  const parts = splitRepoFullName(fullName);
  if (parts === null) {
    return err(new GitHubValidationError(['fullName']));
  }
  const { owner, name } = parts;
  const path = `/user/starred/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const response = await client.getStatus(path, [204], { ...signalOnly(options), method: 'PUT' });
  return map(response, () => undefined);
}

/**
 * Removes the user's star from `owner/name` (T6.07, bulk unstar): `DELETE
 * /user/starred/{owner}/{repo}` with no body, answered by 204. Like starring it needs the
 * optional Starring write permission; a refusal (403) is a typed error.
 */
export async function unstarRepo(
  client: GitHubClient,
  fullName: string,
  options: PageRequestOptions = {},
): Promise<Result<void, GitHubApiError>> {
  const [, owner, name] = FULL_NAME.exec(fullName) ?? [];
  if (owner === undefined || name === undefined) {
    return err(new GitHubValidationError(['fullName']));
  }
  const path = `/user/starred/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const response = await client.getStatus(path, [204], {
    ...signalOnly(options),
    method: 'DELETE',
  });
  return map(response, () => undefined);
}
