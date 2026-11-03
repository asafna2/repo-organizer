// The background's answers to the owner page messages (T7.21, FR-19). Stub: specified by
// owner-handlers.test.ts.
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';

export interface OwnerHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The REST client of the stored token, or null when none is stored. */
  readonly rest?: () => Promise<GitHubClient | null>;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
}

export const createOwnerHandlers: (
  deps?: OwnerHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
