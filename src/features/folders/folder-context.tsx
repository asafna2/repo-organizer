// T4.07: the folder tree of the page in one context, for the sidebar, the folder view, the folder
// pickers and the call numbers on the cards. The tree is the one the index of the user data was
// built with (search/repo-view.ts), so every part shows the tree the counts and the filter use.
// Without a provider (a lone component in a test) the tree is empty.
import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import { outlineNumbers } from './folder-outline';
import { buildFolderTree, type FolderTree } from './folder-tree';

export interface FolderInfo {
  readonly tree: FolderTree;
  /** The call number of each folder ("1.2"), in display order. */
  readonly numbers: ReadonlyMap<string, string>;
  /** False until the user data was read once (a folder route then waits instead of "missing"). */
  readonly ready: boolean;
  /**
   * The last read of the user data failed (Phase 3 UI review M4): a folder that is not in the tree
   * may still exist, so a folder route and the triage queue say so instead of waiting.
   */
  readonly failed: boolean;
}

const EMPTY_INFO: FolderInfo = {
  tree: buildFolderTree([]),
  numbers: new Map(),
  ready: true,
  failed: false,
};

/** The context value for `tree`; memoize it per tree. */
export function folderInfoOf(tree: FolderTree, ready = true, failed = false): FolderInfo {
  return { tree, numbers: outlineNumbers(tree), ready, failed };
}

const FolderInfoContext = createContext<FolderInfo>(EMPTY_INFO);

export function FolderInfoProvider(props: {
  readonly value: FolderInfo;
  readonly children: ReactNode;
}): ReactElement {
  return <FolderInfoContext value={props.value}>{props.children}</FolderInfoContext>;
}

export function useFolderInfo(): FolderInfo {
  return useContext(FolderInfoContext);
}
