// D62, review F5b: whether this device holds any user-data record at all, tombstones included, in
// any user-data table (memberships and import batches too). "Empty" in this sense decides the
// restore: the backup is offered, the probe says `localEmpty`, and the background's restore runs
// only on a device without a single record, so adopting the gist runs over no history of its own.
// Skipping a backup of nothing asks a narrower question (live-user-data.ts).
import { userDataTables } from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';

export async function hasUserRecords(db: RepoOrganizerDb): Promise<boolean> {
  const counts = await Promise.all(userDataTables(db).map((table) => table.limit(1).count()));
  return counts.some((count) => count > 0);
}
