// Whether this device holds user data of its own (D62): a live tag, tagging, note, follow-up,
// folder, link or saved repository. Tombstones do not count, and neither do folder memberships
// or import batches, which only come with other data. A backup of a device without any is never
// taken: restoring it would end everything the sync brought in. Whether the restore may run asks
// for any record at all instead (user-records.ts, review F5b).
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { SyncMeta } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';

const OWN_DATA = [
  'tags',
  'repoTags',
  'notes',
  'followUps',
  'folders',
  'links',
  'savedRepos',
] as const satisfies readonly (keyof UserDataSnapshot)[];

/** The records that are not tombstones. */
export function liveCount(records: readonly Pick<SyncMeta, 'deletedAt'>[]): number {
  return records.filter(isLive).length;
}

export function hasLiveUserData(snapshot: UserDataSnapshot): boolean {
  return OWN_DATA.some((collection) => snapshot[collection].some(isLive));
}
