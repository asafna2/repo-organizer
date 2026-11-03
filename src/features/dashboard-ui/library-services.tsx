// What the library's Phase 3 parts need from the page, in one context: the user data stores (one
// SyncMetaSource, user-stores.ts), the live tag vocabulary, whether the token may star, and the
// GitHub clients built from the stored token. The library route provides it; without a provider
// (a lone component in a test) a default on getDb() and the stored token applies.
import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import { storedTokenClient, storedTokenGraphQLClient } from '@/features/corpus/sync-clients';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { Tag } from '@/shared/db/types';
import { createUserStores, type UserStores } from './user-stores';

export interface GitHubAccess {
  /** A REST client with the stored token, or null without one. */
  readonly rest: () => Promise<GitHubClient | null>;
  /** A GraphQL client with the stored token on the REST client's base, or null without one. */
  readonly graphql: () => Promise<GraphQLClient | null>;
  /**
   * The wait between two star writes (one a second, unstar-runner.ts); a real timer when absent.
   * Tests pass their own, so a run does not take real seconds.
   */
  readonly wait?: (ms: number) => Promise<void>;
}

export interface LibraryServices {
  readonly stores: UserStores;
  /** Every live tag, by normalized name. */
  readonly vocabulary: readonly Tag[];
  /** `auth.profile.canWriteStars`: the token may star (Gate G4 interim default otherwise). */
  readonly canWriteStars: boolean;
  readonly github: GitHubAccess;
}

export const STORED_GITHUB: GitHubAccess = {
  rest: storedTokenClient,
  graphql: async () => {
    const rest = await storedTokenClient();
    return rest === null ? null : storedTokenGraphQLClient(rest);
  },
};

let fallback: LibraryServices | null = null;

function defaultServices(): LibraryServices {
  fallback ??= {
    stores: createUserStores(),
    vocabulary: [],
    canWriteStars: false,
    github: STORED_GITHUB,
  };
  return fallback;
}

const LibraryServicesContext = createContext<LibraryServices | null>(null);

export function LibraryServicesProvider(props: {
  readonly value: LibraryServices;
  readonly children: ReactNode;
}): ReactElement {
  return <LibraryServicesContext value={props.value}>{props.children}</LibraryServicesContext>;
}

export function useLibraryServices(): LibraryServices {
  return useContext(LibraryServicesContext) ?? defaultServices();
}
