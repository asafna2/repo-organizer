// A fresh read of the viewer's GitHub Lists and their items (T4.10, PRD 3.8).
import type { GitHubApiError } from '@/features/github-api/errors';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { ListItemNode } from './lists-graphql';

/** At most this many pages per connection, as a guard against a cursor that never ends. */
export const MAX_LIST_PAGES = 50;

export interface ListRead {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly isPrivate: boolean;
  readonly items: readonly ListItemNode[];
}

export interface ListsRead {
  readonly lists: readonly ListRead[];
  readonly requests: number;
  readonly cost: number | null;
}

export type ListsReadError =
  { readonly code: 'no-access'; readonly messageKey: MessageKey } | GitHubApiError;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const readViewerLists: (
  client: GraphQLClient,
) => Promise<Result<ListsRead, ListsReadError>> = notImplemented;
