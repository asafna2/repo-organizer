// The look for the backup gist that the restore screens show before anything changes (D62). It
// finds the oldest sync gist as the enable button does (a public one is refused), pulls it, and
// answers what it holds: the live records of each kind the screen names (links without the
// privacy markers), when it was saved, the gist's page and how many revisions GitHub keeps. With
// it go whether this device already syncs and whether it holds any record of its own (review F5b:
// tombstones too, user-records.ts), which decide if the restore is offered; with the sync off, the
// records a restore of this same gist saved before it stopped halfway are not its own (review
// round 2 M1, restoring-marker.ts). Read only: no gist, state row, backup or record is written,
// and the answer carries no content of the gist. Its only writes are local markers (review round
// 2 L5): when it finds for certain that nothing waits to be restored (no sync gist in a complete
// listing, or a gist that holds nothing, backup-counts.ts), it forgets the synced-once marker, and
// with it the marker of a restore that stopped halfway, so the library stops saying a backup
// waits; a look that failed forgets nothing. The count of revisions is a nicety: when GitHub
// does not give it, the answer goes without it.
import {
  GIST_DESCRIPTION,
  countGistRevisions,
  listSyncGists,
} from '@/features/github-api/gist-api';
import { err, ok, type Result } from '@/shared/result';
import { holdsAnything, type BackupCounts } from './backup-counts';
import { PUBLIC_FAILURE, apiFailure, type SyncFailure } from './gist-errors';
import { META_FILE } from './gist-payload';
import { pullGist, type Pulled } from './gist-pull';
import type { GistSyncDeps } from './gist-run';
import { loadGistState } from './gist-state-store';
import { liveCount } from './live-user-data';
import { clearRestoring, readRestoring } from './restoring-marker';
import { clearSyncedOnce } from './synced-once';
import { hasUserRecords } from './user-records';

export interface FoundBackup {
  /** The gist's page as GitHub gave it; the message handler keeps it to gist.github.com. */
  readonly gistUrl: string;
  readonly savedAt: string;
  readonly counts: BackupCounts;
  /** Revisions GitHub keeps, the current one included; null when it did not say. */
  readonly revisions: number | null;
}

export interface BackupProbe {
  readonly backup: FoundBackup | null;
  /** The sync is on on this device. */
  readonly syncOn: boolean;
  /**
   * This device holds no user-data record at all, tombstones included (user-records.ts), or, with
   * the sync off, only those a restore of this backup saved before it stopped halfway.
   */
  readonly localEmpty: boolean;
}

export type ProbeDeps = Pick<GistSyncDeps, 'db' | 'client' | 'clock'>;

function countsOf({ payload }: Pulled): BackupCounts {
  const { tags, notes, links, savedRepos, folders, repoTags, followUps } = payload.data;
  return {
    tags: liveCount(tags),
    notes: liveCount(notes),
    links: liveCount(links),
    savedRepos: liveCount(savedRepos),
    folders: liveCount(folders),
    repoTags: liveCount(repoTags),
    followUps: liveCount(followUps),
  };
}

/**
 * When the backup was saved, as its writer said; when that is still to come here (the writer's
 * clock ran ahead), the time GitHub saw the gist change last.
 */
function savedAtOf({ gist, payload }: Pulled, now: number): string {
  const written = payload.meta.writtenAt;
  return Date.parse(written) <= now ? written : gist.updatedAt;
}

async function revisionsOf(deps: ProbeDeps, id: string): Promise<number | null> {
  const counted = await countGistRevisions(deps.client, id);
  return counted.success && counted.data > 0 ? counted.data : null;
}

async function foundBackup(deps: ProbeDeps, id: string): Promise<Result<FoundBackup, SyncFailure>> {
  const now = deps.clock.now();
  const pulled = await pullGist(deps.client, id, { now });
  if (!pulled.success) {
    return pulled;
  }
  return ok({
    gistUrl: pulled.data.gist.htmlUrl,
    savedAt: savedAtOf(pulled.data, now),
    counts: countsOf(pulled.data),
    revisions: await revisionsOf(deps, id),
  });
}

/** Whether this device holds no record of its own (BackupProbe.localEmpty). */
async function emptyHere(deps: ProbeDeps, syncOn: boolean, gistId: string | undefined) {
  if (!(await hasUserRecords(deps.db))) {
    return true;
  }
  return !syncOn && gistId !== undefined && (await readRestoring()) === gistId;
}

/** Nothing waits on GitHub any more: the markers that promise a backup here go. */
async function forgetBackup(): Promise<void> {
  await clearSyncedOnce();
  await clearRestoring();
}

export async function probeBackup(deps: ProbeDeps): Promise<Result<BackupProbe, SyncFailure>> {
  const listed = await listSyncGists(deps.client, META_FILE, GIST_DESCRIPTION);
  if (!listed.success) {
    return err(apiFailure(listed.error));
  }
  const [oldest] = listed.data.gists;
  if (oldest?.isPublic === true) {
    return err(PUBLIC_FAILURE);
  }
  const backup = oldest === undefined ? null : await foundBackup(deps, oldest.id);
  if (backup !== null && !backup.success) {
    return backup;
  }
  if (backup === null ? listed.data.complete : !holdsAnything(backup.data.counts)) {
    await forgetBackup();
  }
  const syncOn = (await loadGistState(deps.db)).enabled;
  return ok({
    backup: backup?.data ?? null,
    syncOn,
    localEmpty: await emptyHere(deps, syncOn, oldest?.id),
  });
}
