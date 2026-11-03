import type { GitHubApiError } from '@/features/github-api/errors';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

export const SAVED_REFRESH_BATCH = 100;

export interface SavedRefreshDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GraphQLClient;
  readonly clock: Clock;
  readonly logger?: Logger;
  readonly batchSize?: number;
}

export interface SavedRefreshResult {
  readonly targets: number;
  readonly requests: number;
  readonly refreshed: number;
  readonly gone: number;
  readonly skipped: number;
  readonly cost: number | null;
}

export type SavedRefreshError =
  GitHubApiError | { readonly code: 'storage'; readonly messageKey: MessageKey };

export function refreshSavedRepos(
  deps: SavedRefreshDeps,
): Promise<Result<SavedRefreshResult, SavedRefreshError>> {
  throw new Error(`not implemented: ${typeof deps}`);
}
