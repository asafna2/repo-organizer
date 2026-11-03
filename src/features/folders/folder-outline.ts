// T4.07, T4.15: the call numbers of the folder tree and the folders the sidebar shows.
import type { FolderNode, FolderTree } from './folder-tree';

export function outlineNumbers(tree: FolderTree): ReadonlyMap<string, string> {
  throw new Error(`not implemented: ${String(tree.roots.length)}`);
}

export function visibleNodes(
  tree: FolderTree,
  collapsed: ReadonlySet<string>,
): readonly FolderNode[] {
  throw new Error(`not implemented: ${String(tree.roots.length + collapsed.size)}`);
}
