// The repositories of an owner page (T7.21, FR-19). Stub: specified by owner-repos-api.test.ts.
import type { GitHubRepoFields } from '@/shared/db/types';
import { err, type Result } from '@/shared/result';
import { GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';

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

export const OWNER_PAGES_MAX = 50;

export const ownerReposPath: (owner: Owner, page: number) => string = () => '';
export const listOwnerRepos: (
  client: GitHubClient,
  login: string,
  page: number,
) => Promise<Result<OwnerReposPage, GitHubApiError>> = () =>
  Promise.resolve(err(new GitHubValidationError(['login'])));
