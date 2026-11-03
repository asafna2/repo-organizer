// Rows left without a source (review H1). A `repos` row that is neither starred nor owned stays
// active only while the repository is saved in the extension (FR-19). Ending a save outside the
// saved store (a replace import, an undo, later Gist sync) leaves such a row behind; it turns
// `gone` like any repository that left its GitHub lists (FR-02): its user data stays, and the
// 30-day cleanup of reconcile.ts applies. The saved store retires the row itself when it ends a
// save (saved-store.ts); this sweep catches every other path. Run it inside a read-write
// transaction that covers `repos` and the tables of the saved probe.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime, Repo } from '@/shared/db/types';
import { createSavedProbe, type UserDataProbe } from './user-data-probe';

/** An active row with no GitHub source: only a live save keeps it in the corpus. */
export function isUnsourced(repo: Repo): boolean {
  return repo.status === 'active' && !repo.sources.starred && !repo.sources.owned;
}

/** The row marked gone at `at`; user data is never touched. */
export function retired(repo: Repo, at: IsoDateTime): Repo {
  return { ...repo, status: 'gone', goneAt: at };
}

/**
 * Marks gone the rows among `rows` that have no source and no live save; returns the rows as they
 * are afterwards. The probe runs only when some row has no source.
 */
export async function retireUnsourced(
  db: RepoOrganizerDb,
  rows: readonly Repo[],
  at: IsoDateTime,
  isSaved: UserDataProbe = createSavedProbe(db),
): Promise<readonly Repo[]> {
  const unsourced = rows.filter(isUnsourced);
  if (unsourced.length === 0) {
    return rows;
  }
  const saved = await isSaved(unsourced.map((repo) => repo.id));
  const leaving: ReadonlySet<number> = new Set(
    unsourced.filter((repo) => !saved.has(repo.id)).map((repo) => repo.id),
  );
  if (leaving.size === 0) {
    return rows;
  }
  const after = rows.map((repo) => (leaving.has(repo.id) ? retired(repo, at) : repo));
  await db.repos.bulkPut(after.filter((repo) => leaving.has(repo.id)));
  return after;
}

/** The sweep over the whole corpus; returns how many rows turned gone. */
export async function retireUnsourcedRepos(db: RepoOrganizerDb, at: IsoDateTime): Promise<number> {
  const rows = await db.repos.toArray();
  const after = await retireUnsourced(db, rows, at);
  return after.filter((repo, index) => repo !== rows[index]).length;
}
