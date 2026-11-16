// Perf (2026-11-12, the user's report of a slow popup): on a repository page the popup reads that
// repository alone, not the whole library: its rows by name (any case, in id order), the first one
// the library has (active, and starred, owned or saved in the extension, as capture-targets.ts
// libraryReposOf keeps them), that repository's own user data, and every folder for the tree. Its
// view is built as the library builds it (search/repo-view.ts), so it is the same view, at a cost
// that does not grow with the library, with one exception (code review P-L2): the GitHub Lists and
// the fork status are not read, so its `listIds` is always empty and its `forkStatus` null. The
// popup shows neither; do not draw them from this view. One read transaction, so a write never
// splits it.
import { buildFolderTree, type FolderTree } from '@/features/folders/folder-tree';
import {
  indexUserData,
  toRepoView,
  type RepoUserData,
  type RepoView,
} from '@/features/search/repo-view';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder, Repo, SavedRepo, Tag } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';

export interface PageEntry {
  /**
   * The library's view of the page's repository, or null when the library does not have it.
   * Without its GitHub Lists (`listIds` empty) and its fork status (`forkStatus` null).
   */
  readonly entry: RepoView | null;
  /** The live folder tree: the names of the repository's folders, and the link form's. */
  readonly tree: FolderTree;
}

function inLibrary(row: Repo, saved: SavedRepo | undefined): boolean {
  const kept = saved !== undefined && isLive(saved);
  return row.status === 'active' && (row.sources.starred || row.sources.owned || kept);
}

function tablesOf(db: RepoOrganizerDb) {
  return [
    db.repos,
    db.savedRepos,
    db.tags,
    db.repoTags,
    db.notes,
    db.links,
    db.folders,
    db.folderItems,
    db.followUps,
  ];
}

/** The user data of repository `id` alone, indexed as the library indexes everyone's. */
async function userDataOf(
  db: RepoOrganizerDb,
  id: number,
  saved: SavedRepo | undefined,
  folders: readonly Folder[],
): Promise<RepoUserData> {
  const [repoTags, note, links, folderItems, followUp] = await Promise.all([
    db.repoTags.where('repoId').equals(id).toArray(),
    db.notes.get(id),
    db.links.where('repoId').equals(id).toArray(),
    db.folderItems.where('repoId').equals(id).toArray(),
    db.followUps.get(id),
  ]);
  const tags = await db.tags.bulkGet(repoTags.map((tagging) => tagging.tagId));
  return indexUserData({
    tags: tags.filter((tag): tag is Tag => tag !== undefined),
    repoTags,
    notes: note === undefined ? [] : [note],
    links,
    savedRepos: saved === undefined ? [] : [saved],
    folders,
    folderItems,
    followUps: followUp === undefined ? [] : [followUp],
  });
}

export function loadPageEntry(db: RepoOrganizerDb, fullName: string): Promise<PageEntry> {
  return db.transaction('r', tablesOf(db), async () => {
    const rows = await db.repos.where('fullName').equalsIgnoreCase(fullName).sortBy('id');
    const saved = await db.savedRepos.bulkGet(rows.map((row) => row.id));
    const folders = await db.folders.toArray();
    const index = rows.findIndex((row, at) => inLibrary(row, saved[at]));
    const row = rows[index];
    if (row === undefined) {
      return { entry: null, tree: buildFolderTree(folders) };
    }
    const data = await userDataOf(db, row.id, saved[index], folders);
    return { entry: toRepoView(row, data), tree: data.folderTree };
  });
}
