// Where folders go among their siblings (FR-18, D42). Folders use the positions of links
// (links/link-order.ts): a move gives the moved folder a position between its new neighbours, so
// it writes that one record, and the siblings are renumbered only when there is no room left.
// When a folder is deleted, its direct subfolders take its place among its siblings, in their
// order, and one whose name a new sibling already has gets " (2)" (D42). Pure functions: the
// folder store stamps and writes what they return.
import {
  MIN_POSITION_GAP,
  POSITION_STEP,
  planMove,
  positionAtEnd,
} from '@/features/links/link-order';
import type { Folder } from '@/shared/db/types';
import { folderNameKey, suffixedFolderName } from './folder-name';
import { compareFolders, type FolderNode, type FolderTree } from './folder-tree';

export interface Placement {
  readonly id: string;
  readonly position: number;
}

/** The siblings of a new or moved folder under `parentId` (null: the top level), in order. */
export function childrenOf(tree: FolderTree, parentId: string | null): readonly Folder[] {
  const nodes = parentId === null ? tree.roots : (tree.byId.get(parentId)?.children ?? []);
  return nodes.map((node) => node.folder);
}

/**
 * The positions that change when folder `movingId` goes to `toIndex` (the end when undefined) in
 * `ordered`: its new siblings in display order, with the folder at its place (same parent) or
 * appended (another parent). A folder that changes parent is always in the result.
 */
export function placeFolder(
  ordered: readonly Folder[],
  movingId: string,
  toIndex: number | undefined,
  parentChanges: boolean,
): readonly Placement[] {
  const plan = planMove(ordered, movingId, toIndex ?? ordered.length - 1);
  if (plan === null || plan.kind === 'none') {
    const rest = ordered.filter((folder) => folder.id !== movingId);
    return parentChanges && plan !== null ? [{ id: movingId, position: positionAtEnd(rest) }] : [];
  }
  if (plan.kind === 'one') {
    return [{ id: plan.id, position: plan.position }];
  }
  const current = new Map(ordered.map((folder) => [folder.id, folder.position]));
  return plan.positions.filter(
    (placement) => placement.id === movingId || current.get(placement.id) !== placement.position,
  );
}

/** `count` increasing positions strictly between the neighbours (null: none), or null. */
function spreadPositions(
  before: number | null,
  after: number | null,
  count: number,
): readonly number[] | null {
  const steps = Array.from({ length: count }, (_, index) => index + 1);
  if (after === null) {
    return steps.map((step) => (before ?? 0) + step * POSITION_STEP);
  }
  if (before === null) {
    return steps.map((step) => after - (count + 1 - step) * POSITION_STEP);
  }
  const gap = (after - before) / (count + 1);
  const positions = steps.map((step) => before + step * gap);
  const ascending = positions.every(
    (position, index) => position > (positions[index - 1] ?? before) && position < after,
  );
  return gap > MIN_POSITION_GAP && ascending ? positions : null;
}

/** Where the lifted `children` go: into the place of `deleted` among `siblings` (without it). */
function liftPlacements(
  siblings: readonly Folder[],
  deleted: Folder,
  children: readonly Folder[],
): readonly Placement[] {
  const insertAt = siblings.filter((sibling) => compareFolders(sibling, deleted) < 0).length;
  const before = siblings[insertAt - 1]?.position ?? null;
  const spread = spreadPositions(before, siblings[insertAt]?.position ?? null, children.length);
  if (spread !== null) {
    return children.map((child, index) => ({
      id: child.id,
      position: spread[index] ?? child.position,
    }));
  }
  const order = [...siblings.slice(0, insertAt), ...children, ...siblings.slice(insertAt)];
  const childIds: ReadonlySet<string> = new Set(children.map((child) => child.id));
  return order
    .map((folder, index) => ({ folder, position: (index + 1) * POSITION_STEP }))
    .filter(({ folder, position }) => childIds.has(folder.id) || folder.position !== position)
    .map(({ folder, position }) => ({ id: folder.id, position }));
}

interface LiftNaming {
  readonly assigned: ReadonlySet<string>;
  readonly names: readonly string[];
}

/** The names of the lifted children: " (2)" where a new sibling or an earlier child has it. */
function liftNames(children: readonly Folder[], siblings: readonly Folder[]): readonly string[] {
  const siblingKeys = siblings.map((sibling) => folderNameKey(sibling.name));
  const avoid = [...siblingKeys, ...children.map((child) => folderNameKey(child.name))];
  const start: LiftNaming = { assigned: new Set(siblingKeys), names: [] };
  return children.reduce<LiftNaming>((naming, child) => {
    const clashes = naming.assigned.has(folderNameKey(child.name));
    const name = clashes
      ? suffixedFolderName(child.name, new Set([...avoid, ...naming.assigned]))
      : child.name;
    return {
      assigned: new Set([...naming.assigned, folderNameKey(name)]),
      names: [...naming.names, name],
    };
  }, start).names;
}

/**
 * The folders that change when `node` is deleted (D42), unstamped: its direct subfolders one
 * level up, in its place and renamed on a clash, and any sibling renumbered to make room.
 */
export function planLift(tree: FolderTree, node: FolderNode): readonly Folder[] {
  const { parentId } = node.folder;
  const siblings = childrenOf(tree, parentId).filter((folder) => folder.id !== node.folder.id);
  const children = node.children.map((child) => child.folder);
  const names = liftNames(children, siblings);
  const placements = new Map(
    liftPlacements(siblings, node.folder, children).map((placement) => [
      placement.id,
      placement.position,
    ]),
  );
  const lifted = children.map((child, index) => ({
    ...child,
    parentId,
    name: names[index] ?? child.name,
    position: placements.get(child.id) ?? child.position,
  }));
  const moved = siblings.flatMap((sibling) => {
    const position = placements.get(sibling.id);
    return position === undefined ? [] : [{ ...sibling, position }];
  });
  return [...lifted, ...moved];
}
