// The GitHub clients of a sync, built from the token in storage.local (PRD 3.10): the REST client
// of the corpus, and a GraphQL client on the same API base for the saved repository refresh
// (T3.24), so both reach the same host (security review M1). Without a stored token there is no
// client and nothing is requested. The token stays inside the clients.
import { createTokenStore } from '@/features/auth/token-store';
import { createGraphQLClient, type GraphQLClient } from '@/features/github-api/graphql-client';
import { createGitHubClient, type GitHubClient } from '@/features/github-api/http-client';

/** A client with the token from storage.local, or null when none is stored or readable. */
export async function storedTokenClient(): Promise<GitHubClient | null> {
  const token = await createTokenStore().loadToken();
  return token.success && token.data !== null ? createGitHubClient({ token: token.data }) : null;
}

/** A GraphQL client with the token from storage.local on the REST client's base, or null. */
export async function storedTokenGraphQLClient(rest: GitHubClient): Promise<GraphQLClient | null> {
  const token = await createTokenStore().loadToken();
  return token.success && token.data !== null
    ? createGraphQLClient({ token: token.data, baseUrl: rest.baseUrl })
    : null;
}
