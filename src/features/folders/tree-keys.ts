// T4.15 (WAI-ARIA tree pattern): what a key does in a folder tree. Up and Down move between the
// visible folders and Home and End go to the first and the last. The "inward" arrow (Right left
// to right, Left right to left) opens a closed folder or moves into an open one; the "outward"
// arrow closes an open folder or moves to its parent. Enter and Space activate the folder (open
// it in the sidebar, check it in a picker). Pure, so both trees share it.
import type { FolderNode } from './folder-tree';

export type TreeKeyAction =
  | { readonly kind: 'focus'; readonly id: string }
  | { readonly kind: 'expand'; readonly id: string }
  | { readonly kind: 'collapse'; readonly id: string }
  | { readonly kind: 'activate'; readonly id: string };

export interface TreeKeyContext {
  /** The folders the tree shows, in display order. */
  readonly visible: readonly FolderNode[];
  readonly collapsed: ReadonlySet<string>;
  readonly rtl: boolean;
}

function focusOn(node: FolderNode | undefined): TreeKeyAction | null {
  return node === undefined ? null : { kind: 'focus', id: node.folder.id };
}

function inward(node: FolderNode, collapsed: ReadonlySet<string>): TreeKeyAction | null {
  const id = node.folder.id;
  if (node.children.length === 0) {
    return null;
  }
  return collapsed.has(id) ? { kind: 'expand', id } : focusOn(node.children[0]);
}

function outward(node: FolderNode, collapsed: ReadonlySet<string>): TreeKeyAction | null {
  const id = node.folder.id;
  if (node.children.length > 0 && !collapsed.has(id)) {
    return { kind: 'collapse', id };
  }
  const parentId = node.ancestorIds.at(-1);
  return parentId === undefined ? null : { kind: 'focus', id: parentId };
}

/** The action for `key` on the folder `currentId`, or null when the key does nothing here. */
export function treeKeyAction(
  key: string,
  currentId: string,
  context: TreeKeyContext,
): TreeKeyAction | null {
  const { visible, collapsed, rtl } = context;
  const index = visible.findIndex((node) => node.folder.id === currentId);
  const node = visible[index];
  if (node === undefined) {
    return null;
  }
  const moves: Readonly<Record<string, () => TreeKeyAction | null>> = {
    ArrowDown: () => focusOn(visible[index + 1]),
    ArrowUp: () => (index === 0 ? null : focusOn(visible[index - 1])),
    Home: () => focusOn(visible[0]),
    End: () => focusOn(visible.at(-1)),
    [rtl ? 'ArrowLeft' : 'ArrowRight']: () => inward(node, collapsed),
    [rtl ? 'ArrowRight' : 'ArrowLeft']: () => outward(node, collapsed),
    Enter: () => ({ kind: 'activate', id: currentId }),
    ' ': () => ({ kind: 'activate', id: currentId }),
  };
  return Object.hasOwn(moves, key) ? (moves[key]?.() ?? null) : null;
}
