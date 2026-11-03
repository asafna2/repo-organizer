// The background's answer to the dashboard's Lists import (T4.10, PRD 3.2): `lists/import` reads
// the viewer's GitHub Lists once and imports them as top-level folders (import-lists.ts). The
// GraphQL client is built from the token in storage.local on the REST client's base, through the
// factories of the sync (corpus/sync-clients.ts), so it reaches the same host (security review
// M1); without a stored token nothing is requested. Gate G1 is undecided, so a token that cannot
// read Lists answers the documented skip, never an error. Writes stamp through the context's one
// sync meta source, like every other writer (review M4). No mutation is ever sent to GitHub.
import { storedTokenClient, storedTokenGraphQLClient } from '@/features/corpus/sync-clients';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { HandlerDataOf, MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import { getSyncMeta } from '@/shared/sync-meta/sync-meta';
import { importLists, type ListsImportDeps, type ListsImportResult } from './import-lists';

export interface ListsHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The GraphQL client of the stored token, or null when none is stored (storedListsClient). */
  readonly getClient?: () => Promise<GraphQLClient | null>;
  /** The rest of the import's dependencies (tests); the context's sync meta source by default. */
  readonly importDeps?: Omit<ListsImportDeps, 'db' | 'client'>;
}

type ListsImportAnswer = HandlerDataOf<MessageDefinitions, 'lists/import'>;

const NO_ACCESS: ListsImportAnswer = {
  status: 'skipped',
  reason: 'no-access',
  messageKey: 'errors.lists.noAccess',
};

/** The GraphQL client of the stored token on the REST client's base, or null. */
export async function storedListsClient(): Promise<GraphQLClient | null> {
  const rest = await storedTokenClient();
  return rest === null ? null : storedTokenGraphQLClient(rest);
}

function answerOf(result: ListsImportResult): ListsImportAnswer {
  return result.status === 'imported' ? result : NO_ACCESS;
}

export function createListsHandlers(
  deps: ListsHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const getClient = deps.getClient ?? storedListsClient;
  return {
    'lists/import': async () => {
      const client = await getClient();
      if (client === null) {
        return err('errors.sync.noToken');
      }
      const db = deps.db ?? getDb();
      const rest = deps.importDeps ?? (db === getDb() ? { meta: getSyncMeta() } : {});
      const result = await importLists({ ...rest, db, client });
      return result.success ? ok(answerOf(result.data)) : err(result.error.messageKey);
    },
  };
}
