// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): what the
// closed panel of a repository page shows at once. Whether the repository is in the library
// (annotations.ts `findLibraryEntries`: an active starred or owned row, or a live save), and the
// fork status of the user's item 17: the repository's own, when it is one of the viewer's forks,
// and the one of the viewer's fork of it, found by the upstream's name (`parentKey`). Only a
// status GitHub could compare counts, and only for a fork the viewer still owns. Nothing else
// leaves here: notes, links and tags still wait for "Show details" (annotations/get).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus, Repo } from '@/shared/db/types';
import type { ForkView, LibraryState } from '@/shared/messaging/protocol-inject';
import { findLibraryEntries } from './annotations';

function isOwnFork(row: Repo | null | undefined): row is Repo {
  return (
    row !== null && row !== undefined && row.status === 'active' && row.sources.owned && row.isFork
  );
}

function viewOf(status: ForkStatus | undefined): ForkView | null {
  return status === undefined || status.state === null
    ? null
    : { state: status.state, aheadBy: status.aheadBy, behindBy: status.behindBy };
}

/** The viewer's own fork of `fullName` with a compared status, if any. */
async function upstreamForkOf(db: RepoOrganizerDb, fullName: string): Promise<ForkView | null> {
  const statuses = await db.forkStatus.where('parentKey').equals(fullName.toLowerCase()).toArray();
  const rows = await db.repos.bulkGet(statuses.map((status) => status.repoId));
  const own = statuses.find((status, index) => isOwnFork(rows[index]) && status.state !== null);
  return viewOf(own);
}

/** The library state of the repository `fullName` (see the file comment). */
export function loadLibraryState(db: RepoOrganizerDb, fullName: string): Promise<LibraryState> {
  return db.transaction('r', [db.repos, db.savedRepos, db.forkStatus], async () => {
    const [entry] = await findLibraryEntries(db, [fullName]);
    const ownFork = entry !== undefined && isOwnFork(entry.row);
    return {
      inLibrary: entry !== undefined,
      fork: ownFork ? viewOf(await db.forkStatus.get(entry.repoId)) : null,
      upstreamFork: await upstreamForkOf(db, fullName),
      folders: [],
      tags: [],
      hasNote: false,
    };
  });
}
