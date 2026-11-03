// The one-time read import of existing GitHub Lists as top-level folders (FR-14, T4.10).
import type { GitHubApiError } from '@/features/github-api/errors';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';

export interface ListsImportDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GraphQLClient;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly meta?: SyncMetaSource;
  readonly newId?: () => string;
}

export type ListsImportResult =
  | {
      readonly status: 'imported';
      readonly lists: number;
      readonly foldersCreated: number;
      readonly foldersReused: number;
      readonly itemsAdded: number;
      readonly itemsSkipped: number;
      readonly requests: number;
    }
  | { readonly status: 'skipped'; readonly reason: 'no-access'; readonly messageKey: MessageKey };

export type ListsImportError = GitHubApiError | UserStoreError;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const importLists: (
  deps: ListsImportDeps,
) => Promise<Result<ListsImportResult, ListsImportError>> = notImplemented;
