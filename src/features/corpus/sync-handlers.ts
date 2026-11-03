import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { RepoStore } from './repo-store';
import type { SyncScheduler } from './sync-scheduler';

export interface SyncHandlerDeps {
  readonly scheduler: SyncScheduler;
  readonly repos: RepoStore;
}

export function createSyncHandlers(deps: SyncHandlerDeps): MessageHandlers<MessageDefinitions> {
  throw new Error(`not implemented: ${typeof deps}`);
}
