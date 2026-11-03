// The background's answer to the dashboard's Lists import (T4.10, PRD 3.2). Stub: specified by
// lists-handlers.test.ts.
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err } from '@/shared/result';
import type { ListsImportDeps } from './import-lists';

export interface ListsHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The GraphQL client of the stored token, or null when none is stored (storedListsClient). */
  readonly getClient?: () => Promise<GraphQLClient | null>;
  /** The rest of the import's dependencies (tests); the context's sync meta source by default. */
  readonly importDeps?: Omit<ListsImportDeps, 'db' | 'client'>;
}

/** The GraphQL client of the stored token on the REST client's base, or null. */
export function storedListsClient(): Promise<GraphQLClient | null> {
  return Promise.resolve(null);
}

function notImplemented(): MessageHandlers<MessageDefinitions> {
  return { 'lists/import': () => Promise.resolve(err('errors.messaging.unsupported')) };
}

export const createListsHandlers: (deps?: ListsHandlerDeps) => MessageHandlers<MessageDefinitions> =
  notImplemented;
