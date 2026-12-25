// D63: the originals of the user's own forks, read from IndexedDB in one batch: the forks' status
// rows, the rows of the names they give (any case), and the saves of those rows, for rule A of the
// review of 2026-12-25 (only a repository the library has counts: active, and starred, owned or
// saved in the extension; then the lower id). Never the fork itself. The background's answers on
// github.com (inject/original-tags.ts) and the popup's view of the page's repository
// (links/page-entry.ts) share it; the dashboard links its views the same way in memory
// (search/fork-links.ts). The caller's read transaction needs forkStatus, repos and savedRepos.
import { isOwnFork, reposByName } from '@/features/search/fork-links';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus, Repo } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';

/** An own fork, its status row and its original in the library. */
export interface ForkOriginal {
  readonly forkId: number;
  readonly status: ForkStatus;
  readonly original: Repo;
}

/** The original in the library of each own fork among `rows` that has one, in their order. */
export async function originalsOf(
  db: RepoOrganizerDb,
  rows: readonly Repo[],
): Promise<readonly ForkOriginal[]> {
  const forks = rows.filter(isOwnFork);
  if (forks.length === 0) {
    return [];
  }
  const statuses = await db.forkStatus.bulkGet(forks.map((fork) => fork.id));
  const keys = statuses.flatMap((status) => status?.parentKey ?? []);
  if (keys.length === 0) {
    return [];
  }
  const candidates = await db.repos.where('fullName').anyOfIgnoreCase(keys).toArray();
  const saves = await db.savedRepos.bulkGet(candidates.map((row) => row.id));
  const saved = new Set(
    saves.flatMap((row) => (row !== undefined && isLive(row) ? [row.repoId] : [])),
  );
  const byName = reposByName(candidates, new Set(keys), saved);
  return forks.flatMap((fork, index) => {
    const status = statuses[index];
    const key = status?.parentKey ?? null;
    const original = key === null ? undefined : byName.get(key);
    return status === undefined || original === undefined || original.id === fork.id
      ? []
      : [{ forkId: fork.id, status, original }];
  });
}
