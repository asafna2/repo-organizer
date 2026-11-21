// Folders in the Gist merge (FR-06, FR-18, PRD 3.7, T8.14, R25). Three steps, none with a clock:
// 1. Twins: live folders of one name (trim, NFC, case folding) under one parent, neither mapped
//    to a GitHub List, merge. The smallest id stays; the other ends, and its subfolders, live
//    memberships and live links move to the folder that stays. Moved subfolders can meet twins
//    of their own there, so the step repeats until no twin is left.
// 2. `repairTree` (folders/folder-tree.ts): a folder whose parent is deleted or missing moves to
//    the top level, the folder of a cycle updated last moves to the top level, a level 5 folder
//    moves to the top level with its subtree, and of two siblings that keep one name (a mapped
//    twin, or a folder a repair moved) one gets " (2)". Deterministic and idempotent. A folder
//    whose parent chain reaches a missing folder (unreadable here, or not here yet) is left out of
//    the repair and left as it is (code review H4).
// 3. A live membership or folder link whose folder is deleted ends; a deleted twin with a live
//    twin of its name and place sends its live children there instead, whenever they show up
//    (code review H3). A missing folder ends nothing.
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
      return isLive(folder) ? ended(folder) : folder;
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
  const redirects = tombstoneRedirects(current, moves);
  return { folders: applyMoves(current, redirects), moves: new Map([...moves, ...redirects]) };
}

/**
 * Code review H3: a deleted folder with a live unmapped folder of its name and place sends its
 * live children there, whenever they show up: a repository added to a twin after another device
 * merged that twin away moves into the folder that stayed instead of leaving it.
 */
function tombstoneRedirects(
  folders: readonly Folder[],
  moves: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
  const live = folders.filter((folder) => isLive(folder) && folder.githubList === null);
  const keepers = new Map(
    [...Map.groupBy(live, twinKey)].map(([key, group]) => [
      key,
      group.toSorted((a, b) => compareText(a.id, b.id))[0]?.id ?? '',
    ]),
  );
  return new Map(
    folders.flatMap((folder) => {
      const keeper = keepers.get(twinKey(folder));
      return isLive(folder) || moves.has(folder.id) || keeper === undefined || keeper === ''
        ? []
        : [[folder.id, keeper] as const];
    }),
  );
}

/**
 * Code review H4: the live folders whose parent chain reaches a folder this data lacks (a record
 * this build could not read, or one not here yet). They are left as they are: no repair moves
 * them, and a device stores them only once the parent is there (local-plan.ts).
 */
export function danglingFolders(folders: readonly Folder[]): ReadonlySet<string> {
  const present = new Map(folders.map((folder) => [folder.id, folder]));
  const dangling = (folder: Folder, depth: number): boolean => {
    if (folder.parentId === null || depth > folders.length) {
      return false;
    }
    const parent = present.get(folder.parentId);
    return parent === undefined || dangling(parent, depth + 1);
  };
  return new Set(
    folders.filter((folder) => isLive(folder) && dangling(folder, 0)).map((f) => f.id),
  );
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
  const dangling = danglingFolders(twins.folders);
  const settled = twins.folders.filter((folder) => !dangling.has(folder.id));
  const repaired = repairTree(settled);
  const changed: ReadonlySet<Folder> = new Set(repaired.changed);
  const fixed = new Map(repaired.folders.map((f) => [f.id, changed.has(f) ? bumped(f) : f]));
  const folders = twins.folders.map((folder) => fixed.get(folder.id) ?? folder);
  // Only a known deletion ends a child; a missing folder may be unreadable here, or still coming.
  const dead: ReadonlySet<string> = new Set(folders.filter((f) => !isLive(f)).map((f) => f.id));
  const folderItems = moveItems(sets.folderItems, twins.moves).map((item) =>
    isLive(item) && dead.has(item.folderId) ? ended(item) : item,
  );
  const links = moveLinks(sets.links, twins.moves).map((link) =>
    isLive(link) && link.folderId !== null && dead.has(link.folderId) ? ended(link) : link,
  );
  return { folders, folderItems, links, repairs: repaired.repairs };
}
