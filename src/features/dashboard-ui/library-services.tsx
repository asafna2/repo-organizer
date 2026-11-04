// What the library's Phase 3 parts need from the page, in one context: the user data stores (one
// SyncMetaSource, user-stores.ts), the live tag vocabulary, whether the token may star, and the
// GitHub clients built from the stored token: one to read, and one to write (T7.23), whose
// writes never retry a secondary limit in place. The library route provides it; without a
// provider (a lone component in a test) a default on getDb() and the stored token applies.
import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import {
  storedTokenClient,
  storedTokenGraphQLClient,
  storedWriteClient,
} from '@/features/corpus/sync-clients';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { Tag } from '@/shared/db/types';
import { createUserStores, type UserStores } from './user-stores';

export interface GitHubAccess {
  /** A REST client with the stored token, or null without one. */
  readonly rest: () => Promise<GitHubClient | null>;
  /**
   * The REST client of GitHub writes (a star, an unstar) with the stored token, or null without
   * one. It never retries a secondary limit in place: the write bucket pauses every writer for it.
   */
  readonly write: () => Promise<GitHubClient | null>;
  /** A GraphQL client with the stored token on the REST client's base, or null without one. */
  readonly graphql: () => Promise<GraphQLClient | null>;
  /**
   * The wait for a slot of the write bucket (one star write a second, unstar-runner.ts); a real
   * timer when absent. Tests pass their own, so a run does not take real seconds.
   */
  readonly wait?: (ms: number) => Promise<void>;
  /**
   * The bucket every GitHub write shares (T7.23); when absent, the one on storage.local with the
   * system clock. Tests pass one on a clock of their own.
   */
  readonly throttle?: WriteThrottle;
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
  write: storedWriteClient,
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
