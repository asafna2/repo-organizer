// Folders in the Gist merge (FR-06, FR-18, PRD 3.7, T8.14, R25). Three steps, none with a clock:
// 1. Twins: live folders of one name (trim, NFC, case folding) under one parent, neither mapped
//    to a GitHub List, merge. The smallest id stays; the other ends, and its subfolders, live
//    memberships and live links move to the folder that stays. Moved subfolders can meet twins
//    of their own there, so the step repeats until no twin is left.
// 2. `repairTree` (folders/folder-tree.ts): a folder whose parent is deleted or missing moves to
//    the top level, the folder of a cycle updated last moves to the top level, a level 5 folder
//    moves to the top level with its subtree, and of two siblings that keep one name (a mapped
//    twin, or a folder a repair moved) one gets " (2)". Deterministic and idempotent.
// 3. A live membership or folder link whose folder is deleted or missing ends.
// Every record a step changes gets `updatedAt + 1 ms` (lww.ts), so the changed version wins over
// the one it came from; the sync stamps them as changes of the device that merged (gist-sync.ts).
import { folderNameKey } from '@/features/folders/folder-name';
import { repairTree, type TreeRepair } from '@/features/folders/folder-tree';
import type { Folder, FolderItem, Link } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { bumped, ended, newerRecord } from './lww';
import { compareText } from './sync-data';

export interface FolderSets {
  readonly folders: readonly Folder[];
  readonly folderItems: readonly FolderItem[];
  readonly links: readonly Link[];
}

export interface FolderMergeResult extends FolderSets {
  readonly repairs: readonly TreeRepair[];
}

const itemKey = (item: FolderItem) => `${item.folderId}:${String(item.repoId)}`;
const twinKey = (folder: Folder) => `${folder.parentId ?? ''}\n${folderNameKey(folder.name)}`;

/** Ended folder id -> the folder that stayed, for one round of the twin rule. */
function twinMoves(folders: readonly Folder[]): ReadonlyMap<string, string> {
  const candidates = folders.filter((folder) => isLive(folder) && folder.githubList === null);
  const groups = [...Map.groupBy(candidates, twinKey).values()].filter((g) => g.length > 1);
  return new Map(
    groups.flatMap((group) => {
      const [keeper, ...losers] = group.toSorted((a, b) => compareText(a.id, b.id));
      return keeper === undefined ? [] : losers.map((folder) => [folder.id, keeper.id] as const);
    }),
  );
}

function applyMoves(folders: readonly Folder[], moves: ReadonlyMap<string, string>) {
  return folders.map((folder) => {
    if (moves.has(folder.id)) {
      return ended(folder);
    }
    const parent = folder.parentId === null ? undefined : moves.get(folder.parentId);
    return parent !== undefined && isLive(folder) ? bumped(folder, { parentId: parent }) : folder;
  });
}

/** The folders with no twin left, and where each ended twin went (followed to the end). */
function mergeTwins(folders: readonly Folder[]) {
  let current = folders;
  let moves: ReadonlyMap<string, string> = new Map();
  for (let round = 0; round <= folders.length; round += 1) {
    const found = twinMoves(current);
    if (found.size === 0) {
      break;
    }
    current = applyMoves(current, found);
    const follow = (id: string) => found.get(id) ?? id;
    moves = new Map([...[...moves].map(([from, to]) => [from, follow(to)] as const), ...found]);
  }
  return { folders: current, moves };
}

function moveItems(items: readonly FolderItem[], moves: ReadonlyMap<string, string>) {
  const placed = items.flatMap((item) => {
    const target = moves.get(item.folderId);
    return target === undefined || !isLive(item)
      ? [item]
      : [ended(item), { ...item, folderId: target }];
  });
  return [...Map.groupBy(placed, itemKey).values()].map((versions) => versions.reduce(newerRecord));
}

function moveLinks(links: readonly Link[], moves: ReadonlyMap<string, string>) {
  return links.map((link) => {
    const target = link.folderId === null ? undefined : moves.get(link.folderId);
    return target === undefined || !isLive(link) ? link : bumped(link, { folderId: target });
  });
}

/** The folder rules of the merge; see the file comment. */
export function normalizeFolders(sets: FolderSets): FolderMergeResult {
  const twins = mergeTwins(sets.folders);
  const repaired = repairTree(twins.folders);
  const changed: ReadonlySet<Folder> = new Set(repaired.changed);
  const folders = repaired.folders.map((folder) => (changed.has(folder) ? bumped(folder) : folder));
  const live: ReadonlySet<string> = new Set(folders.filter(isLive).map((folder) => folder.id));
  const folderItems = moveItems(sets.folderItems, twins.moves).map((item) =>
    isLive(item) && !live.has(item.folderId) ? ended(item) : item,
  );
  const links = moveLinks(sets.links, twins.moves).map((link) =>
    isLive(link) && link.folderId !== null && !live.has(link.folderId) ? ended(link) : link,
  );
  return { folders, folderItems, links, repairs: repaired.repairs };
}
