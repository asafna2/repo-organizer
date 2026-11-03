// The background's answers to the content script's link messages (T7.16). Stub: specified by
// link-handlers.test.ts.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';

export interface LinkHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
}

export const createLinkHandlers: (
  deps?: LinkHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
