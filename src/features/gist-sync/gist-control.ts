// The controls of the Gist sync messages in the background (gist-handlers.ts), on the scheduler's
// lock: run now, enable, disable, and delete the gist (security review L5) with the stored token.
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { storedGistDeps } from './gist-clients';
import { deleteSyncGist } from './gist-enable';
import type { GistControl } from './gist-handlers';
import type { GistScheduler } from './gist-scheduler';

async function deleteWithToken(): Promise<Result<void, MessageKey>> {
  const deps = await storedGistDeps();
  if (deps === null) {
    return err('errors.sync.noToken');
  }
  const deleted = await deleteSyncGist(deps);
  return deleted.success ? ok(undefined) : err(deleted.error.messageKey);
}

export function gistControl(scheduler: GistScheduler): GistControl {
  return {
    runNow: () => scheduler.runNow(),
    enable: () => scheduler.enable(),
    disable: () => scheduler.disable(),
    deleteGist: async () => (await scheduler.exclusive(deleteWithToken)) ?? err('errors.gist.busy'),
  };
}
