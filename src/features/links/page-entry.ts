import { buildFolderTree, type FolderTree } from '@/features/folders/folder-tree';
import type { RepoView } from '@/features/search/repo-view';
import type { RepoOrganizerDb } from '@/shared/db/db';

export interface PageEntry {
  readonly entry: RepoView | null;
  readonly tree: FolderTree;
}

export function loadPageEntry(db: RepoOrganizerDb, fullName: string): Promise<PageEntry> {
  return Promise.resolve({ entry: null, tree: buildFolderTree(db.name === fullName ? [] : []) });
}
