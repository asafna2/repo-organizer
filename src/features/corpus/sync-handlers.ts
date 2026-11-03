// The background's answers to the dashboard's sync messages (PRD 3.2): start, cancel, status,
// and pages of stored repositories. `sync/start` answers as soon as the lock is taken or
// refused; the sync itself goes on in the background and reports through `sync.progress`.
import { err, ok } from '@/shared/result';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { RepoStore } from './repo-store';
import type { SyncScheduler } from './sync-scheduler';

export interface SyncHandlerDeps {
  readonly scheduler: SyncScheduler;
  readonly repos: RepoStore;
}

export function createSyncHandlers(deps: SyncHandlerDeps): MessageHandlers<MessageDefinitions> {
  const { scheduler, repos } = deps;
  return {
    'sync/start': async ({ mode }) => {
      const outcome = await scheduler.start(mode);
      if (outcome.status === 'no-token') {
        return err('errors.sync.noToken');
      }
      // The run goes on after the answer; its result reaches the dashboard via sync.progress.
      return ok({ accepted: outcome.status === 'started' });
    },
    'sync/cancel': () => Promise.resolve(ok({ accepted: scheduler.cancel() })),
    'sync/status': async () => ok(await scheduler.status()),
    'repos/list': async ({ offset, limit }) =>
      ok({ total: await repos.count(), items: await repos.list(offset, limit) }),
  };
}
