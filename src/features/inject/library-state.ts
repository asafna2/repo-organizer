// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): what the
// closed panel of a repository page shows at once. Whether the repository is in the library
// (annotations.ts `findLibraryEntries`: an active starred or owned row, or a live save), and the
// fork status of the user's item 17: the repository's own, when it is one of the viewer's forks,
// and the one of the viewer's fork of it, found by the upstream's name (`parentKey`). Only a
// status GitHub could compare counts, and only for a fork the viewer still owns. D59 (try-out
// 2026-11-12, the user's choice): for a repository in the library also its live folders (by their
// own names) and tags, and whether it has a note. The note itself and the links still wait for
// "Show details" (annotations/get).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder, ForkStatus, Repo } from '@/shared/db/types';
import {
  FOLDERS_PER_REPO_MAX,
  type FolderChip,
  type ForkView,
  type LibraryState,
  type TagChip,
} from '@/shared/messaging/protocol-inject';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { findLibraryEntries, tagsByRepo } from './annotations';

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

/** The live folders that hold repository `repoId` through a live membership, by name. */
async function foldersOf(db: RepoOrganizerDb, repoId: number): Promise<readonly FolderChip[]> {
  const items = await db.folderItems.where('repoId').equals(repoId).filter(isLive).toArray();
  const folders = await db.folders.bulkGet(items.map((item) => item.folderId));
  return folders
    .filter((folder): folder is Folder => folder !== undefined && isLive(folder))
    .toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .slice(0, FOLDERS_PER_REPO_MAX)
    .map((folder) => ({ id: folder.id, name: folder.name }));
}

interface Organized {
  readonly folders: readonly FolderChip[];
  readonly tags: readonly TagChip[];
  readonly hasNote: boolean;
}

const UNSORTED: Organized = { folders: [], tags: [], hasNote: false };

/** D59: the folders, tags and note flag of repository `repoId` of the library. */
async function organizedOf(db: RepoOrganizerDb, repoId: number): Promise<Organized> {
  const [folders, tags, note] = await Promise.all([
    foldersOf(db, repoId),
    tagsByRepo(db, [repoId]),
    db.notes.get(repoId),
  ]);
  const hasNote = note !== undefined && isLive(note) && note.body.trim() !== '';
  return { folders, tags: tags.get(repoId) ?? [], hasNote };
}

function stateTables(db: RepoOrganizerDb) {
  return [
    db.repos,
    db.savedRepos,
    db.forkStatus,
    db.folderItems,
    db.folders,
    db.repoTags,
    db.tags,
    db.notes,
  ];
}

/** The library state of the repository `fullName` (see the file comment). */
export function loadLibraryState(db: RepoOrganizerDb, fullName: string): Promise<LibraryState> {
  return db.transaction('r', stateTables(db), async () => {
    const [entry] = await findLibraryEntries(db, [fullName]);
    const ownFork = entry !== undefined && isOwnFork(entry.row);
    return {
      inLibrary: entry !== undefined,
      fork: ownFork ? viewOf(await db.forkStatus.get(entry.repoId)) : null,
      upstreamFork: await upstreamForkOf(db, fullName),
      ...(entry === undefined ? UNSORTED : await organizedOf(db, entry.repoId)),
    };
  });
}
