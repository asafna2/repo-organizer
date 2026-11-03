// T3.26 (and T3.25 for a gone repository): save a repository in the extension by `owner/name`.
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { Result } from '@/shared/result';
import type { ActionFailure } from './star-repo';

export type SaveByNameOutcome =
  | { readonly kind: 'saved'; readonly repoId: number; readonly fullName: string }
  | { readonly kind: 'exists'; readonly repoId: number; readonly fullName: string };

export interface SaveByNameDeps {
  readonly stores: UserStores;
  readonly graphql: () => Promise<GraphQLClient | null>;
}

export function saveRepoByName(
  deps: SaveByNameDeps,
  fullName: string,
): Promise<Result<SaveByNameOutcome, ActionFailure>> {
  throw new Error(`not implemented: ${typeof deps} ${fullName}`);
}
