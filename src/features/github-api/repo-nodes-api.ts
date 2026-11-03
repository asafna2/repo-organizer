import type { GitHubRepoFields } from '@/shared/db/types';
import type { Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GraphQLClient } from './graphql-client';

export const MAX_REPOS_PER_REQUEST = 100;

export type RepoLookup =
  | { readonly kind: 'found'; readonly repo: GitHubRepoFields }
  | { readonly kind: 'missing' }
  | { readonly kind: 'invalid'; readonly paths: readonly string[] };

export interface RepoLookupBatch {
  readonly items: readonly RepoLookup[];
  readonly cost: number | null;
}

export function lookupReposByNodeId(
  client: GraphQLClient,
  nodeIds: readonly string[],
): Promise<Result<RepoLookupBatch, GitHubApiError>> {
  throw new Error(`not implemented: ${typeof client} ${typeof nodeIds}`);
}

export function lookupReposByFullName(
  client: GraphQLClient,
  fullNames: readonly string[],
): Promise<Result<RepoLookupBatch, GitHubApiError>> {
  throw new Error(`not implemented: ${typeof client} ${typeof fullNames}`);
}
