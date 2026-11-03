import { planBulk } from '../../src/features/bulk/bulk-plan';
import type { BulkAction, BulkPlan } from '../../src/features/bulk/bulk-types';
import { buildRepoViews, indexUserData, type RepoView } from '../../src/features/search/repo-view';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import type { SyncMeta } from '../../src/shared/db/types';
import { isLive } from '../../src/shared/sync-meta/sync-meta';

// Shared helpers for the Phase 6 bulk action and undo tests (T6.05-T6.07, T6.13).

const STAMP_KEYS: ReadonlySet<string> = new Set(['updatedAt', 'deletedAt', 'deviceId']);

/** The repository views of everything in `db`, as the dashboard builds them. */
export async function repoViewsOf(db: RepoOrganizerDb): Promise<readonly RepoView[]> {
  const repos = await db.repos.toArray();
  return buildRepoViews(
    repos,
    indexUserData({
      tags: await db.tags.toArray(),
      repoTags: await db.repoTags.toArray(),
      notes: await db.notes.toArray(),
      links: await db.links.toArray(),
      savedRepos: await db.savedRepos.toArray(),
      folders: await db.folders.toArray(),
      folderItems: await db.folderItems.toArray(),
      followUps: await db.followUps.toArray(),
    }),
  );
}

/** The plan of `action` over the repositories `ids`, from what `db` holds now. */
export async function planFor(
  db: RepoOrganizerDb,
  action: BulkAction,
  ids: readonly number[],
  canWriteStars = true,
): Promise<BulkPlan> {
  const views = await repoViewsOf(db);
  const wanted: ReadonlySet<number> = new Set(ids);
  const result = planBulk(
    action,
    views.filter((view) => wanted.has(view.id)),
    { tags: await db.tags.toArray(), folders: await db.folders.toArray(), canWriteStars },
  );
  if (!result.success) {
    throw new Error(`Expected a plan, got ${result.error.code}.`);
  }
  return result.data;
}

function withoutStamps<T extends SyncMeta>(record: T): Omit<T, keyof SyncMeta> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !STAMP_KEYS.has(key))) as Omit<
    T,
    keyof SyncMeta
  >;
}

function live<T extends SyncMeta>(records: readonly T[]): readonly Omit<T, keyof SyncMeta>[] {
  return records.filter(isLive).map(withoutStamps);
}

/**
 * The state "apply then undo" must give back (PRD 3.3, T6.05): every live user record without
 * its SyncMeta stamps, which must move forward for last-write-wins, every `repos` row as it is,
 * and the undo log. A record the action created and the undo ended is a tombstone: not live.
 */
export async function liveState(db: RepoOrganizerDb): Promise<Readonly<Record<string, unknown>>> {
  return {
    repos: await db.repos.toArray(),
    tags: live(await db.tags.toArray()),
    repoTags: live(await db.repoTags.toArray()),
    folders: live(await db.folders.toArray()),
    folderItems: live(await db.folderItems.toArray()),
    followUps: live(await db.followUps.toArray()),
    savedRepos: live(await db.savedRepos.toArray()),
    notes: live(await db.notes.toArray()),
    links: live(await db.links.toArray()),
    undoLog: await db.undoLog.toArray(),
  };
}
