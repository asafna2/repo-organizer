// T4.15: the keys of the WAI-ARIA tree pattern for the folder trees.
import type { FolderNode } from './folder-tree';

export type TreeKeyAction =
  | { readonly kind: 'focus'; readonly id: string }
  | { readonly kind: 'expand'; readonly id: string }
  | { readonly kind: 'collapse'; readonly id: string }
  | { readonly kind: 'activate'; readonly id: string };

export interface TreeKeyContext {
  readonly visible: readonly FolderNode[];
  readonly collapsed: ReadonlySet<string>;
  readonly rtl: boolean;
}

export function treeKeyAction(
  key: string,
  currentId: string,
  context: TreeKeyContext,
): TreeKeyAction | null {
  throw new Error(`not implemented: ${key} ${currentId} ${String(context.rtl)}`);
}
