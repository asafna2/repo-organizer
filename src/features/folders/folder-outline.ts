// T4.07, T4.15 (Main.dc.html): the call numbers of the folder tree and the folders the sidebar
// shows. A call number is the folder's place in the outline of the tree, in display order: the
// top-level folders are "1", "2", ..., and the subfolders of "1" are "1.1", "1.2", ... The cards
// show the call number of a repository's folder, like a shelf mark in a library catalog. Pure
// functions over the tree that folder-tree.ts builds.
import type { FolderNode, FolderTree } from './folder-tree';

function numberNodes(
  nodes: readonly FolderNode[],
  prefix: string,
): readonly (readonly [string, string])[] {
  return nodes.flatMap((node, index) => {
    const place = String(index + 1);
    const number = prefix === '' ? place : `${prefix}.${place}`;
    return [[node.folder.id, number] as const, ...numberNodes(node.children, number)];
  });
}

/** The call number of every folder, in display order (each folder before its subfolders). */
export function outlineNumbers(tree: FolderTree): ReadonlyMap<string, string> {
  return new Map(numberNodes(tree.roots, ''));
}

function visibleFrom(
  nodes: readonly FolderNode[],
  collapsed: ReadonlySet<string>,
): readonly FolderNode[] {
  return nodes.flatMap((node) => [
    node,
    ...(collapsed.has(node.folder.id) ? [] : visibleFrom(node.children, collapsed)),
  ]);
}

/** The folders a tree shows, in display order: none below a collapsed folder. */
export function visibleNodes(
  tree: FolderTree,
  collapsed: ReadonlySet<string>,
): readonly FolderNode[] {
  return visibleFrom(tree.roots, collapsed);
}

/** The folders that share `node`'s parent, in display order (its set for aria-setsize). */
export function siblingsOf(tree: FolderTree, node: FolderNode): readonly FolderNode[] {
  const parentId = node.ancestorIds.at(-1);
  return parentId === undefined ? tree.roots : (tree.byId.get(parentId)?.children ?? [node]);
}
