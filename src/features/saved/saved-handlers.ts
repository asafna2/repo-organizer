// The background's answers to the content script's saved messages (T7.24, FR-19, PRD 3.2): the
// panel of a repository page saves that repository in the extension, or ends its saved state,
// and only for the repository of the sender's page. Saving asks GitHub for the repository by
// name (save-by-name.ts), so nothing the page says about it is stored; a repository already in
// the library is reported, not saved again.
import { storedTokenClient, storedTokenGraphQLClient } from '@/features/corpus/sync-clients';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import { findLibraryEntries } from '@/features/inject/annotations';
import { isSenderRepoPage } from '@/features/inject/sender-page';
import { createLinkStore } from '@/features/links/link-store';
import { createNoteStore } from '@/features/notes/note-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import { saveRepoByName } from './save-by-name';
import { createSavedStore } from './saved-store';

export interface SavedHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  /** The GraphQL client of the stored token, or null when none is stored. */
  readonly graphql?: () => Promise<GraphQLClient | null>;
}

async function storedGraphQLClient(): Promise<GraphQLClient | null> {
  const rest = await storedTokenClient();
  return rest === null ? null : storedTokenGraphQLClient(rest);
}

function storesOf(db: RepoOrganizerDb, deps: UserStoreDeps): UserStores {
  return {
    db,
    tags: createTagStore(db, deps),
    repoTags: createRepoTagStore(db, deps),
    notes: createNoteStore(db, deps),
    links: createLinkStore(db, deps),
    saved: createSavedStore(db, deps),
  };
}

export function createSavedHandlers(
  deps: SavedHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const stores = storesOf(db, deps.storeDeps ?? {});
  const graphql = deps.graphql ?? storedGraphQLClient;
  return {
    'saved/add': async ({ fullName }, { sender }) => {
      if (!isSenderRepoPage(sender, fullName)) {
        return err('errors.inject.otherPage');
      }
      const saved = await saveRepoByName({ stores, graphql }, fullName);
      return saved.success
        ? ok({ status: saved.data.kind, repoId: saved.data.repoId })
        : err(saved.error.messageKey);
    },
    'saved/remove': async ({ fullName }, { sender }) => {
      if (!isSenderRepoPage(sender, fullName)) {
        return err('errors.inject.otherPage');
      }
      const [entry] = await findLibraryEntries(db, [fullName]);
      if (entry?.saved == null) {
        return ok({ removed: false });
      }
      const removed = await stores.saved.remove(entry.repoId);
      return removed.success ? ok({ removed: true }) : err(removed.error.messageKey);
    },
  };
}
