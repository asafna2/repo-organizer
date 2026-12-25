// Perf (2026-11-12, the user's report of a slow popup): on a repository page the popup reads that
// repository alone, not the whole library: its rows by name (any case, in id order), the first one
// the library has (active, and starred, owned or saved in the extension, as capture-targets.ts
// libraryReposOf keeps them), that repository's own user data, and every folder for the tree. Its
// view is built as the library builds it (search/repo-view.ts), so it is the same view, at a cost
// that does not grow with the library, with one exception (code review P-L2): the GitHub Lists are
// not read, so its `listIds` is always empty, and the fork status only for D63 below, so its
// `forkStatus` is null otherwise. The popup shows neither; do not draw them from this view. D63
// (code review LOW-2): with the setting `forkTags` on, an own fork's view also gets its original's
// tags, the original found as the background finds it (forks/original-lookup.ts, rule A: only one
// the library has), and both views are built together as the library builds them. One read
// transaction, so a write never splits it.
import { buildFolderTree, type FolderTree } from '@/features/folders/folder-tree';
import { originalsOf, type ForkOriginal } from '@/features/forks/original-lookup';
import {
  buildRepoViews,
  indexUserData,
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
    db.forkStatus,
  ];
}

export interface PageEntryOptions {
  /** D63: an own fork shows its original's tags (settings.v1 `forkTags`); off when left out. */
  readonly forkTags?: boolean;
}

/**
 * The user data of repository `id` alone, indexed as the library indexes everyone's; D63: with
 * the taggings, the save and the fork status that its original lends it.
 */
async function userDataOf(
  db: RepoOrganizerDb,
  id: number,
  saved: SavedRepo | undefined,
  folders: readonly Folder[],
  original: ForkOriginal | undefined,
): Promise<RepoUserData> {
  const tagged = original === undefined ? [id] : [id, original.original.id];
  const [repoTags, note, links, folderItems, followUp, lent] = await Promise.all([
    db.repoTags.where('repoId').anyOf(tagged).toArray(),
    db.notes.get(id),
    db.links.where('repoId').equals(id).toArray(),
    db.folderItems.where('repoId').equals(id).toArray(),
    db.followUps.get(id),
    original === undefined ? undefined : db.savedRepos.get(original.original.id),
  ]);
  const tags = await db.tags.bulkGet([...new Set(repoTags.map((tagging) => tagging.tagId))]);
  return indexUserData({
    tags: tags.filter((tag): tag is Tag => tag !== undefined),
    repoTags,
    notes: note === undefined ? [] : [note],
    links,
    savedRepos: [saved, lent].filter((row): row is SavedRepo => row !== undefined),
    folders,
    folderItems,
    followUps: followUp === undefined ? [] : [followUp],
    forkStatus: original === undefined ? [] : [original.status],
  });
}

export function loadPageEntry(
  db: RepoOrganizerDb,
  fullName: string,
  options: PageEntryOptions = {},
): Promise<PageEntry> {
  const forkTags = options.forkTags ?? false;
  return db.transaction('r', tablesOf(db), async () => {
    const rows = await db.repos.where('fullName').equalsIgnoreCase(fullName).sortBy('id');
    const saved = await db.savedRepos.bulkGet(rows.map((row) => row.id));
    const folders = await db.folders.toArray();
    const index = rows.findIndex((row, at) => inLibrary(row, saved[at]));
    const row = rows[index];
    if (row === undefined) {
      return { entry: null, tree: buildFolderTree(folders) };
    }
    const [original] = forkTags ? await originalsOf(db, [row]) : [];
    const data = await userDataOf(db, row.id, saved[index], folders, original);
    const repos = original === undefined ? [row] : [row, original.original];
    const [entry = null] = buildRepoViews(repos, data, { forkTags });
    return { entry, tree: data.folderTree };
  });
}
