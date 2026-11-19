// The controls of the Gist sync messages in the background (gist-handlers.ts), on the scheduler's
// lock: run now, enable, disable, delete the gist (security review L5) with the stored token, and
// restore a sync backup (no token needed).
import { getDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { systemClock } from '@/shared/time/clock';
import { storedGistDeps } from './gist-clients';
import { deleteSyncGist } from './gist-enable';
import { restoreSyncBackup } from './gist-restore';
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
    // No token needed: a restore makes no network call. The alarms follow the state after it.
    restoreBackup: async (id) =>
      (await scheduler.exclusive(() =>
        restoreSyncBackup({ db: getDb(), clock: systemClock }, id),
      )) ?? err('errors.gist.busy'),
  };
}
