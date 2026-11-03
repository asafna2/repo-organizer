// T4.15, FR-18: the folder tree of the sidebar.
import type { ReactElement } from 'react';
import type { FolderTree as Tree } from './folder-tree';

export interface FolderTreeProps {
  readonly tree: Tree;
  /** Repositories per folder, its subfolders included (D43). */
  readonly counts: ReadonlyMap<string, number>;
  /** The call number of each folder ("1.2"). */
  readonly numbers: ReadonlyMap<string, string>;
  /** The folder open in the main column, or null. */
  readonly currentId: string | null;
  readonly collapsed: ReadonlySet<string>;
  readonly onExpandedChange: (id: string, expanded: boolean) => void;
  readonly onOpen: (id: string) => void;
}

export function FolderTree(props: FolderTreeProps): ReactElement {
  throw new Error(`not implemented: ${String(props.tree.roots.length)}`);
}
