// The controls of the Gist sync messages in the background (gist-handlers.ts), on the scheduler's
// lock: run now, enable, disable, delete the gist (security review L5) with the stored token, and
// restore a sync backup (no token needed). The look for the backup (D62) reads only, so it takes
// no lock; without a stored token it requests nothing and, unlike a run, leaves the state alone.
// A deleted gist takes the synced-once marker with it (review F5a), and the marker of a restore
// that stopped halfway (review round 2 M1); turning the sync off takes neither.
import { getDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { getSyncMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock } from '@/shared/time/clock';
import { browser } from 'wxt/browser';
import { probeBackup, type BackupProbe } from './backup-probe';
import { storedGistDeps } from './gist-clients';
import { deleteSyncGist } from './gist-enable';
import { restoreSyncBackup, type RestoreDeps } from './gist-restore';
import { clearRestoring } from './restoring-marker';
import { clearSyncedOnce } from './synced-once';
import type { GistControl } from './gist-handlers';
import type { GistScheduler } from './gist-scheduler';

async function deleteWithToken(): Promise<Result<void, MessageKey>> {
  const deps = await storedGistDeps();
  if (deps === null) {
    return err('errors.sync.noToken');
  }
  const deleted = await deleteSyncGist(deps);
  if (!deleted.success) {
    return err(deleted.error.messageKey);
  }
  // The markers promise a backup, or a restore of one, that is gone now.
  await clearSyncedOnce();
  await clearRestoring();
  return ok(undefined);
}

async function findWithToken(): Promise<Result<BackupProbe, MessageKey>> {
  const deps = await storedGistDeps();
  if (deps === null) {
    return err('errors.sync.noToken');
  }
  const probed = await probeBackup(deps);
  return probed.success ? probed : err(probed.error.messageKey);
}

function restoreDeps(): RestoreDeps {
  return {
    db: getDb(),
    clock: systemClock,
    meta: getSyncMeta(),
    appVersion: browser.runtime.getManifest().version,
  };
}

export function gistControl(scheduler: GistScheduler): GistControl {
  return {
    runNow: () => scheduler.runNow(),
    enable: () => scheduler.enable(),
    disable: () => scheduler.disable(),
    deleteGist: async () => (await scheduler.exclusive(deleteWithToken)) ?? err('errors.gist.busy'),
    // No token needed: a restore makes no network call. The alarms follow the state after it.
    restoreBackup: async (id) =>
      (await scheduler.exclusive(() => restoreSyncBackup(restoreDeps(), id))) ??
      err('errors.gist.busy'),
    findBackup: findWithToken,
    restore: () => scheduler.restore(),
  };
}
