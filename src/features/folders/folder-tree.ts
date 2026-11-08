// The folder tree (FR-18, D41, PRD 3.3 and 3.7; T4.14): pure functions over folder records,
// built in memory from all folders (there is no `parentId` index). Live folders form a tree:
// `parentId` null is the top level (level 1), there are at most four levels, there is no cycle,
// and no two siblings have names that match after trim, NFC and case folding. Tombstones are not
// part of the tree. Siblings are shown by `position`, then by id, so every device agrees.
//
// `repairTree` restores those rules after a Gist merge or an import in merge mode, where moves
// and deletions made on two devices meet (R25). Its rules run in this order: a live folder whose
// parent is missing or deleted moves to the top level; the most recently updated folder of a
// cycle (by `(updatedAt, deviceId)`) moves to the top level; a level 5 folder moves to the top
// level with its subtree, as often as needed; and of two siblings with one name, the one a repair
// moved there, or else the newer one, gets " (2)". It is deterministic (the order of its input
// does not matter) and idempotent, never changes its input, and stamps nothing: the caller writes
// each changed folder as an ordinary stamped update, so two devices converge through LWW.
import type { Folder } from '@/shared/db/types';
import { compareSyncMeta, isLive } from '@/shared/sync-meta/sync-meta';
import { folderNameKey, suffixedFolderName } from './folder-name';

/** D41: a top-level folder is level 1, and there are at most 4 levels. */
export const MAX_FOLDER_DEPTH = 4;

export interface FolderNode {
  readonly folder: Folder;
  /** 1 for a top-level folder. */
  readonly depth: number;
  /** The ids of its ancestors, from the top level down. */
  readonly ancestorIds: readonly string[];
  /** Its live subfolders, in display order. */
  readonly children: readonly FolderNode[];
}

export interface FolderTree {
  /** The top-level folders, in display order. */
  readonly roots: readonly FolderNode[];
  /** The node of every live folder. */
  readonly byId: ReadonlyMap<string, FolderNode>;
}

export type MoveCheck = 'ok' | 'not-found' | 'parent-not-found' | 'into-itself' | 'too-deep';

export type TreeIssueKind = 'missing-parent' | 'cycle' | 'too-deep' | 'duplicate-name';

/** The first rule a tree breaks, naming the first folder (in input order) that breaks it. */
export interface TreeIssue {
  readonly kind: TreeIssueKind;
  readonly folderId: string;
}

export type TreeRepairRule = 'orphan' | 'cycle' | 'depth' | 'name';

export interface TreeRepair {
  readonly folderId: string;
  readonly rule: TreeRepairRule;
}

export interface TreeRepairResult {
  /** Every input folder in input order; a repaired one is a new object with its new parent or name. */
  readonly folders: readonly Folder[];
  /** Only the repaired folders, unstamped. */
  readonly changed: readonly Folder[];
  /** What was done, in rule order and then by folder id. */
  readonly repairs: readonly TreeRepair[];
}

type ParentMap = ReadonlyMap<string, string | null>;

interface RepairState {
  readonly parentOf: ParentMap;
  readonly repairs: readonly TreeRepair[];
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Display order among siblings: by position, then by id. */
export function compareFolders(a: Folder, b: Folder): number {
  return a.position - b.position || compareText(a.id, b.id);
}

function buildNode(
  folder: Folder,
  ancestorIds: readonly string[],
  byParent: ReadonlyMap<string | null, readonly Folder[]>,
): FolderNode {
  const path = [...ancestorIds, folder.id];
  const children = (byParent.get(folder.id) ?? []).map((child) => buildNode(child, path, byParent));
  return { folder, depth: path.length, ancestorIds, children };
}

function flattenNodes(nodes: readonly FolderNode[]): readonly FolderNode[] {
  return nodes.flatMap((node) => [node, ...flattenNodes(node.children)]);
}

/**
 * The tree of the live folders. It is built over `repairTree`'s view, so a folder whose stored
 * place breaks a rule still shows (at the place a repair would give it) instead of vanishing.
 */
export function buildFolderTree(folders: readonly Folder[]): FolderTree {
  const live = repairTree(folders).folders.filter(isLive).toSorted(compareFolders);
  const byParent = Map.groupBy(live, (folder) => folder.parentId);
  const roots = (byParent.get(null) ?? []).map((folder) => buildNode(folder, [], byParent));
  return { roots, byId: new Map(flattenNodes(roots).map((node) => [node.folder.id, node])) };
}

/** Every node in display order: each folder before its subfolders. */
export function flattenTree(tree: FolderTree): readonly FolderNode[] {
  return flattenNodes(tree.roots);
}

/** The folder and all of its descendants, in display order. */
export function subtreeIds(node: FolderNode): readonly string[] {
  return flattenNodes([node]).map((each) => each.folder.id);
}

/** The levels of the subtree: 1 for a folder without subfolders. */
export function subtreeHeight(node: FolderNode): number {
  return 1 + Math.max(0, ...node.children.map(subtreeHeight));
}

/** The breadcrumbs: the folders from the top level down to `id`; empty for an unknown id. */
export function folderPath(tree: FolderTree, id: string): readonly Folder[] {
  const node = tree.byId.get(id);
  if (node === undefined) {
    return [];
  }
  const ancestors = node.ancestorIds.flatMap((ancestorId) => {
    const ancestor = tree.byId.get(ancestorId);
    return ancestor === undefined ? [] : [ancestor.folder];
  });
  return [...ancestors, node.folder];
}

/** Whether a new subfolder may go under `parentId` (null: the top level). */
export function canAddSubfolder(tree: FolderTree, parentId: string | null): boolean {
  if (parentId === null) {
    return true;
  }
  const parent = tree.byId.get(parentId);
  return parent !== undefined && parent.depth < MAX_FOLDER_DEPTH;
}

/** Whether folder `id` may move under `parentId` (null: the top level). Names are not checked. */
export function checkMove(tree: FolderTree, id: string, parentId: string | null): MoveCheck {
  const node = tree.byId.get(id);
  if (node === undefined) {
    return 'not-found';
  }
  if (parentId === null) {
    return 'ok';
  }
  const target = tree.byId.get(parentId);
  if (target === undefined) {
    return 'parent-not-found';
  }
  if (parentId === id || target.ancestorIds.includes(id)) {
    return 'into-itself';
  }
  return target.depth + subtreeHeight(node) > MAX_FOLDER_DEPTH ? 'too-deep' : 'ok';
}

/** The parents "Move to..." offers for folder `id`: the top level (null) first, then the tree. */
export function moveTargets(tree: FolderTree, id: string): readonly (string | null)[] {
  if (!tree.byId.has(id)) {
    return [];
  }
  const candidates = [null, ...flattenTree(tree).map((node) => node.folder.id)];
  return candidates.filter((parentId) => checkMove(tree, id, parentId) === 'ok');
}

/**
 * The ids level by level, down from the top level (review M7: one pass, not a walk up from every
 * folder). A folder whose parent chain never reaches the top level is not in any level: with every
 * parent present, it walks up into a cycle.
 */
function* levelsDown(parentOf: ParentMap): Generator<readonly string[]> {
  const byParent = Map.groupBy(parentOf.keys(), (id) => parentOf.get(id) ?? null);
  let level: readonly string[] = byParent.get(null) ?? [];
  while (level.length > 0) {
    yield level;
    level = level.flatMap((id) => byParent.get(id) ?? []);
  }
}

/** The level of every folder the top level reaches: 1 for a top-level folder. */
function levelsOf(parentOf: ParentMap): ReadonlyMap<string, number> {
  return new Map(
    [...levelsDown(parentOf)].flatMap((ids, index) => ids.map((id) => [id, index + 1] as const)),
  );
}

function siblingKey(folder: Folder): string {
  return `${folder.parentId ?? ''}\n${folderNameKey(folder.name)}`;
}

/** The first folder that has an earlier sibling of the same name. */
function firstDuplicateName(live: readonly Folder[]): Folder | undefined {
  const keys = live.map(siblingKey);
  const firstIndex = new Map(keys.map((key, index) => [key, index] as const).toReversed());
  return live.find((folder, index) => firstIndex.get(siblingKey(folder)) !== index);
}

/** The first rule the live folders break, or null for a valid tree (import, store checks). */
export function findTreeIssue(folders: readonly Folder[]): TreeIssue | null {
  const live = folders.filter(isLive);
  const parentOf: ParentMap = new Map(live.map((folder) => [folder.id, folder.parentId]));
  const orphan = live.find((folder) => folder.parentId !== null && !parentOf.has(folder.parentId));
  if (orphan !== undefined) {
    return { kind: 'missing-parent', folderId: orphan.id };
  }
  const levels = levelsOf(parentOf);
  const checks: readonly [TreeIssueKind, (folder: Folder) => boolean][] = [
    ['cycle', (folder) => !levels.has(folder.id)],
    ['too-deep', (folder) => (levels.get(folder.id) ?? 0) > MAX_FOLDER_DEPTH],
  ];
  for (const [kind, breaks] of checks) {
    const found = live.find(breaks);
    if (found !== undefined) {
      return { kind, folderId: found.id };
    }
  }
  const twin = firstDuplicateName(live);
  return twin === undefined ? null : { kind: 'duplicate-name', folderId: twin.id };
}

/** Moves the folders `ids` to the top level and records why, in the order given. */
function liftInOrder(
  state: RepairState,
  ids: readonly string[],
  rule: TreeRepairRule,
): RepairState {
  const lifted: ReadonlySet<string> = new Set(ids);
  const parentOf = new Map(
    [...state.parentOf].map(([id, parent]) => [id, lifted.has(id) ? null : parent] as const),
  );
  const repairs = ids.map((folderId) => ({ folderId, rule }));
  return { parentOf, repairs: [...state.repairs, ...repairs] };
}

/** Moves the folders `ids` to the top level and records why, by id. */
function liftAll(state: RepairState, ids: readonly string[], rule: TreeRepairRule): RepairState {
  return liftInOrder(state, ids.toSorted(compareText), rule);
}

function liftOrphans(state: RepairState): RepairState {
  const orphans = [...state.parentOf]
    .filter(([, parent]) => parent !== null && !state.parentOf.has(parent))
    .map(([id]) => id);
  return orphans.length === 0 ? state : liftAll(state, orphans, 'orphan');
}

/** The smallest id whose parent chain runs into a cycle, or undefined (no orphans left). */
function firstLooped(parentOf: ParentMap): string | undefined {
  const levels = levelsOf(parentOf);
  const looped = [...parentOf.keys()].filter((id) => !levels.has(id));
  return looped.reduce<string | undefined>(
    (min, id) => (min === undefined || compareText(id, min) < 0 ? id : min),
    undefined,
  );
}

/** The folders of the cycle the walk up from `start` runs into: Floyd's walk, O(its length). */
function cycleAbove(parentOf: ParentMap, start: string): readonly string[] {
  // Every folder on the way has its parent in the map; a missing one would end as a self-loop.
  const up = (id: string): string => parentOf.get(id) ?? id;
  let slow = up(start);
  let fast = up(up(start));
  while (slow !== fast) {
    slow = up(slow);
    fast = up(up(fast));
  }
  let length = 1;
  for (let at = up(slow); at !== slow; at = up(at)) {
    length += 1;
  }
  let member = slow;
  return Array.from({ length }, () => {
    const id = member;
    member = up(member);
    return id;
  });
}

function newestOf(ids: readonly string[], byId: ReadonlyMap<string, Folder>): string {
  const members = ids.flatMap((id) => {
    const folder = byId.get(id);
    return folder === undefined ? [] : [folder];
  });
  const newest = members.toSorted((a, b) => compareSyncMeta(a, b) || compareText(a.id, b.id));
  return newest.at(-1)?.id ?? ids[0] ?? '';
}

/** Breaks the cycle met first when walking up in id order, then the next, until none is left. */
function breakCycles(state: RepairState, byId: ReadonlyMap<string, Folder>): RepairState {
  let current = state;
  let looped = firstLooped(current.parentOf);
  while (looped !== undefined) {
    current = liftAll(current, [newestOf(cycleAbove(current.parentOf, looped), byId)], 'cycle');
    looped = firstLooped(current.parentOf);
  }
  return current;
}

/**
 * Lifting the level 5 folders puts a folder of level d at level d - 4, so the rounds of the rule
 * lift exactly the folders of levels 5, 9, 13 and so on: all of them at once, recorded round by
 * round and by id within a round.
 */
function liftTooDeep(state: RepairState): RepairState {
  const deep = [...levelsOf(state.parentOf)]
    .filter(([, level]) => level > MAX_FOLDER_DEPTH && (level - 1) % MAX_FOLDER_DEPTH === 0)
    .toSorted(([a, levelA], [b, levelB]) => levelA - levelB || compareText(a, b));
  return deep.length === 0
    ? state
    : liftInOrder(
        state,
        deep.map(([id]) => id),
        'depth',
      );
}

interface Naming {
  readonly taken: ReadonlySet<string>;
  readonly seen: ReadonlySet<string>;
  readonly renamed: readonly (readonly [string, string])[];
}

/**
 * New names for the twins among one parent's folders: the moved or newer twin is renamed. Only
 * the twins are walked (a lone name never changes and is only "taken"), so a large level with no
 * twins costs one pass.
 */
function nameSiblings(siblings: readonly Folder[], moved: ReadonlySet<string>): Naming['renamed'] {
  const byKey = Map.groupBy(siblings, (folder) => folderNameKey(folder.name));
  const twins = [...byKey.values()].filter((group) => group.length > 1).flat();
  const ordered = twins.toSorted(
    (a, b) =>
      Number(moved.has(a.id)) - Number(moved.has(b.id)) ||
      compareSyncMeta(a, b) ||
      compareText(a.id, b.id),
  );
  const start: Naming = { taken: new Set(byKey.keys()), seen: new Set(), renamed: [] };
  return ordered.reduce<Naming>((naming, folder) => {
    const key = folderNameKey(folder.name);
    if (!naming.seen.has(key)) {
      return { ...naming, seen: new Set([...naming.seen, key]) };
    }
    const name = suffixedFolderName(folder.name, naming.taken);
    const newKey = folderNameKey(name);
    return {
      taken: new Set([...naming.taken, newKey]),
      seen: new Set([...naming.seen, newKey]),
      renamed: [...naming.renamed, [folder.id, name] as const],
    };
  }, start).renamed;
}

function renameTwins(
  live: readonly Folder[],
  parentOf: ParentMap,
  moved: ReadonlySet<string>,
): ReadonlyMap<string, string> {
  const placed = live.map((folder) => ({ ...folder, parentId: parentOf.get(folder.id) ?? null }));
  const groups = Map.groupBy(placed, (folder) => folder.parentId);
  return new Map([...groups.values()].flatMap((siblings) => nameSiblings(siblings, moved)));
}

/** The folders with every tree rule restored; see the file comment for the rules. */
export function repairTree(folders: readonly Folder[]): TreeRepairResult {
  const live = folders.filter(isLive);
  const byId = new Map(live.map((folder) => [folder.id, folder]));
  const start: RepairState = {
    parentOf: new Map(live.map((folder) => [folder.id, folder.parentId])),
    repairs: [],
  };
  const placed = liftTooDeep(breakCycles(liftOrphans(start), byId));
  const moved = new Set(placed.repairs.map((repair) => repair.folderId));
  const names = renameTwins(live, placed.parentOf, moved);
  const nameRepairs = [...names.keys()]
    .toSorted(compareText)
    .map((folderId) => ({ folderId, rule: 'name' as const }));
  const repaired = folders.map((folder) => {
    if (!isLive(folder)) {
      return folder;
    }
    const parentId = placed.parentOf.get(folder.id) ?? null;
    const name = names.get(folder.id) ?? folder.name;
    return parentId === folder.parentId && name === folder.name
      ? folder
      : { ...folder, parentId, name };
  });
  const changed = repaired.filter((folder, index) => folder !== folders[index]);
  return { folders: repaired, changed, repairs: [...placed.repairs, ...nameRepairs] };
}
