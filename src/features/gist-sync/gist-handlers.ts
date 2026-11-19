// Phase 8 (PRD 3.2, 3.7): the background's Gist sync messages. Not built yet.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { ScheduledOutcome } from './gist-scheduler';

export interface GistControl {
  readonly runNow: () => Promise<ScheduledOutcome>;
  readonly enable: () => Promise<ScheduledOutcome>;
  readonly disable: () => Promise<void>;
}

export interface GistHandlerDeps {
  readonly control: GistControl;
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
}

export const createGistHandlers: (
  deps: GistHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
