// Which repositories have user data (PRD 3.5 "cleanup"): reconcile never marks a saved repository
// gone, and the 30-day cleanup never deletes a gone repository that has a live tag, note, link,
// saved state, live membership in a live folder or open follow-up (FR-02, FR-06, FR-08, FR-17,
// FR-19). Tombstones do not count, or nothing would ever be purged, and neither does a done
// follow-up. The probes read the user data tables directly through their `repoId` keys and
// indexes. They run inside the read-write transactions of reconcile (review M7), so they make
// Dexie calls only (no fetch, no timer) and only on `userDataTables`.
import type { Table } from 'dexie';
import { FOLDER_PROBE_TABLES, reposInLiveFolders } from '@/features/folders/folder-probe';
import {
  FOLLOW_UP_PROBE_TABLES,
  reposWithLiveFollowUp,
} from '@/features/follow-ups/follow-up-probe';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SyncMeta } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';

/** The ids among `ids` that have the data the probe looks for. */
export type UserDataProbe = (ids: readonly number[]) => Promise<ReadonlySet<number>>;

type RepoRecord = Pick<SyncMeta, 'deletedAt'> & { readonly repoId: number | null };

/** The tables the probes read: a transaction that runs a probe holds all of them. */
export function userDataTables(db: RepoOrganizerDb): readonly Table[] {
  const probed = [...FOLDER_PROBE_TABLES, ...FOLLOW_UP_PROBE_TABLES].map((name) => db.table(name));
  return [db.tags, db.repoTags, db.notes, db.links, db.savedRepos, ...probed];
}

function liveRepoIds(records: readonly (RepoRecord | undefined)[]): readonly number[] {
  return records.flatMap((record) =>
    record !== undefined && record.repoId !== null && isLive(record) ? [record.repoId] : [],
  );
}

/**
 * Repositories with a live tag, note, link (repository-owned) or saved state, a live membership
 * in a live folder, or an open follow-up.
 */
export function createUserDataProbe(db: RepoOrganizerDb): UserDataProbe {
  return async (ids) => {
    if (ids.length === 0) {
      return new Set<number>();
    }
    const keys = [...ids];
    const [tagged, notes, links, saved, inFolders, followedUp] = await Promise.all([
      db.repoTags.where('repoId').anyOf(keys).toArray(),
      db.notes.bulkGet(keys),
      db.links.where('repoId').anyOf(keys).toArray(),
      db.savedRepos.bulkGet(keys),
      reposInLiveFolders(db, keys),
      reposWithLiveFollowUp(db, keys),
    ]);
    const live = [tagged, notes, links, saved].flatMap(liveRepoIds);
    return new Set([...live, ...inFolders, ...followedUp]);
  };
}

/** Repositories that are saved in the extension now (a live SavedRepo). */
export function createSavedProbe(db: RepoOrganizerDb): UserDataProbe {
  return async (ids) => {
    if (ids.length === 0) {
      return new Set<number>();
    }
    return new Set(liveRepoIds(await db.savedRepos.bulkGet([...ids])));
  };
}
