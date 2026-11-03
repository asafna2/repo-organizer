// Folders in an import in merge mode (T4.09, T4.14; PRD 3.3, 3.7). A file folder with the name of
// a live local folder under the same parent is that folder, as a tag is the tag of its name: it
// takes the local id, and its memberships, links and subfolders follow it (top-down, so
// subfolders then meet the local subfolders of the same name). Neither may be mapped to a GitHub
// List (Phase 9), and a folder that both sides have by id merges by id instead: a local one is
// never a twin, and a file folder whose id this device has (live or deleted) never looks for one
// (Phase 4 review M8, like the tag rule of Phase 3 review M1). Then every record merges by last
// write wins, and `repairTree` fixes what two valid trees can make together: a cycle, a folder
// whose parent was deleted, level 5, or two siblings of one name. The repaired folders come back
// unstamped; the import stamps them as changes of this device.
import { folderNameKey } from '@/features/folders/folder-name';
import { repairTree } from '@/features/folders/folder-tree';
import type { Folder, FolderItem, Link } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { itemKey } from './export-file-integrity';
import { mergeByKey, type KeyedMerge } from './import-merge';
import type { UserDataSnapshot } from './user-data-snapshot';

export interface FolderUnification {
  /** The file's folders under the ids and parents they are written with. */
  readonly folders: readonly Folder[];
  /** File folder id -> the id it is written under. */
  readonly idMap: ReadonlyMap<string, string>;
}

export interface FolderMerge {
  readonly folders: KeyedMerge<Folder>;
  readonly folderItems: KeyedMerge<FolderItem>;
  /** The file's links, the ones owned by a folder moved with their folder. */
  readonly links: readonly Link[];
  /** The folders the tree repair changes after the merge, unstamped. */
  readonly repaired: readonly Folder[];
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function twinKey(parentId: string | null, name: string): string {
  return `${parentId ?? ''}\n${folderNameKey(name)}`;
}

/** The level of a file folder within the file (a missing parent counts as the top level). */
function levelIn(byId: ReadonlyMap<string, Folder>, folder: Folder): number {
  let level = 1;
  let parent = folder.parentId;
  while (parent !== null && byId.has(parent) && level <= byId.size) {
    level += 1;
    parent = byId.get(parent)?.parentId ?? null;
  }
  return level;
}

/** Moves each file folder onto the live local folder of its name and place, top-down. */
export function unifyFolders(
  local: readonly Folder[],
  incoming: readonly Folder[],
): FolderUnification {
  const incomingIds: ReadonlySet<string> = new Set(incoming.map((folder) => folder.id));
  const localIds: ReadonlySet<string> = new Set(local.map((folder) => folder.id));
  const twins = new Map(
    local
      .filter((f) => isLive(f) && f.githubList === null && !incomingIds.has(f.id))
      .map((folder) => [twinKey(folder.parentId, folder.name), folder.id] as const),
  );
  const byId = new Map(incoming.map((folder) => [folder.id, folder]));
  const topDown = incoming.toSorted(
    (a, b) => levelIn(byId, a) - levelIn(byId, b) || compareText(a.id, b.id),
  );
  const parentIn = (map: ReadonlyMap<string, string>, folder: Folder) =>
    folder.parentId === null ? null : (map.get(folder.parentId) ?? folder.parentId);
  const idMap = topDown.reduce<ReadonlyMap<string, string>>((map, folder) => {
    const unifies = isLive(folder) && folder.githubList === null && !localIds.has(folder.id);
    const twin = unifies ? twins.get(twinKey(parentIn(map, folder), folder.name)) : undefined;
    return new Map([...map, [folder.id, twin ?? folder.id]]);
  }, new Map());
  const folders = incoming.map((folder) => {
    const id = idMap.get(folder.id) ?? folder.id;
    const parentId = parentIn(idMap, folder);
    return id === folder.id && parentId === folder.parentId ? folder : { ...folder, id, parentId };
  });
  return { folders, idMap };
}

/** The folder part of a merge: unify, merge by key, move folder links, then repair the tree. */
export function planFolderMerge(
  current: UserDataSnapshot,
  incoming: UserDataSnapshot,
): FolderMerge {
  const unified = unifyFolders(current.folders, incoming.folders);
  const moved = (folderId: string) => unified.idMap.get(folderId) ?? folderId;
  const items = incoming.folderItems.map((item) =>
    moved(item.folderId) === item.folderId ? item : { ...item, folderId: moved(item.folderId) },
  );
  const links = incoming.links.map((link) =>
    link.folderId === null || moved(link.folderId) === link.folderId
      ? link
      : { ...link, folderId: moved(link.folderId) },
  );
  const folders = mergeByKey(current.folders, unified.folders, (folder) => folder.id);
  const folderItems = mergeByKey(current.folderItems, items, itemKey);
  const written: ReadonlySet<string> = new Set(folders.writes.map((folder) => folder.id));
  const merged = [...current.folders.filter((f) => !written.has(f.id)), ...folders.writes];
  return { folders, folderItems, links, repaired: repairTree(merged).changed };
}
