// Which repositories have an open follow-up, for the corpus cleanup of PRD 3.5: a gone repository
// with a follow-up still to come has user data, so the 30-day cleanup keeps it (FR-02, FR-08). A
// done follow-up is finished and a tombstone is deleted, so neither counts. Dexie only: it reads
// the tables named in FOLLOW_UP_PROBE_TABLES and works alone or inside a transaction that covers
// them, such as the cleanup's own. It is wired into the user data probe of corpus/ at merge time.
import type { RepoOrganizerDb } from '@/shared/db/db';
import { isLive } from '@/shared/sync-meta/sync-meta';

/** The tables `reposWithLiveFollowUp` reads; a transaction around it must cover them. */
export const FOLLOW_UP_PROBE_TABLES = ['followUps'] as const;

/** The ids among `ids` with a live, open follow-up. */
export async function reposWithLiveFollowUp(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlySet<number>> {
  if (ids.length === 0) {
    return new Set<number>();
  }
  const records = await db.followUps.bulkGet([...ids]);
  return new Set(
    records.flatMap((record) =>
      record !== undefined && isLive(record) && record.status === 'open' ? [record.repoId] : [],
    ),
  );
}
