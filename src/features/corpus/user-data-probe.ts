// Which repositories have user data (PRD 3.5 "cleanup"): reconcile never marks a saved repository
// gone, and the 30-day cleanup never deletes a gone repository that has a live tag, note, link
// or saved state (FR-02, FR-17, FR-19). Tombstones do not count, or nothing would ever be purged.
// The probes read the user data tables directly through their `repoId` keys and indexes. Phase 4
// adds folder memberships and Phase 5 follow-up dates here.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SyncMeta } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';

/** The ids among `ids` that have the data the probe looks for. */
export type UserDataProbe = (ids: readonly number[]) => Promise<ReadonlySet<number>>;

type RepoRecord = Pick<SyncMeta, 'deletedAt'> & { readonly repoId: number | null };

function liveRepoIds(records: readonly (RepoRecord | undefined)[]): readonly number[] {
  return records.flatMap((record) =>
    record !== undefined && record.repoId !== null && isLive(record) ? [record.repoId] : [],
  );
}

/** Repositories with a live tag, note, link (repository-owned) or saved state. */
export function createUserDataProbe(db: RepoOrganizerDb): UserDataProbe {
  return async (ids) => {
    if (ids.length === 0) {
      return new Set<number>();
    }
    const keys = [...ids];
    const [tagged, notes, links, saved] = await Promise.all([
      db.repoTags.where('repoId').anyOf(keys).toArray(),
      db.notes.bulkGet(keys),
      db.links.where('repoId').anyOf(keys).toArray(),
      db.savedRepos.bulkGet(keys),
    ]);
    return new Set([tagged, notes, links, saved].flatMap(liveRepoIds));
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
