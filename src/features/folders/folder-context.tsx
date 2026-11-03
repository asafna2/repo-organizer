// T4.07: the folder tree of the page, for the sidebar, the folder view, the pickers and the cards.
import type { ReactElement, ReactNode } from 'react';
import type { FolderTree } from './folder-tree';

export interface FolderInfo {
  readonly tree: FolderTree;
  /** The call number of each folder ("1.2"), in display order. */
  readonly numbers: ReadonlyMap<string, string>;
  /** False until the user data was read once. */
  readonly ready: boolean;
}

export function folderInfoOf(tree: FolderTree, ready = true): FolderInfo {
  throw new Error(`not implemented: ${String(tree.roots.length)} ${String(ready)}`);
}

export function FolderInfoProvider(props: {
  readonly value: FolderInfo;
  readonly children: ReactNode;
}): ReactElement {
  throw new Error(`not implemented: ${String(props.value.ready)}`);
}

export function useFolderInfo(): FolderInfo {
  throw new Error('not implemented');
}
