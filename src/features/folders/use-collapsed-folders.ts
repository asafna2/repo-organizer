// T4.15: the folders closed in the sidebar tree, kept in storage.local.

export interface CollapsedFolders {
  /** The ids of the collapsed folders. */
  readonly collapsed: ReadonlySet<string>;
  /** False until the stored state has been read once. */
  readonly ready: boolean;
  readonly setExpanded: (id: string, expanded: boolean) => void;
}

export function useCollapsedFolders(): CollapsedFolders {
  throw new Error('not implemented');
}
