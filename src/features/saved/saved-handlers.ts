// The background's answers to the content script's saved messages (T7.24). Stub: specified by
// saved-handlers.test.ts.
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';

export interface SavedHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  /** The GraphQL client of the stored token, or null when none is stored. */
  readonly graphql?: () => Promise<GraphQLClient | null>;
}

export const createSavedHandlers: (
  deps?: SavedHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
