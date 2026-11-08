// A GitHub client with the stored token, for extension pages (the dashboard's API budget). The
// token stays inside the client; without a stored token nothing is requested.
import { createGitHubClient, type GitHubClient } from '@/features/github-api/http-client';
import { createTokenStore } from './token-store';

export async function loadStoredClient(): Promise<GitHubClient | null> {
  const token = await createTokenStore().loadToken();
  return token.success && token.data !== null ? createGitHubClient({ token: token.data }) : null;
}
