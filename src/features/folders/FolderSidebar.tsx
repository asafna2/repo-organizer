// T4.07: the folder parts of the sidebar.
import type { ReactElement } from 'react';
import type { RepoFilters } from '@/features/search/filters';
import type { RepoView } from '@/features/search/repo-view';

export interface FolderSidebarProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** The folder open in the main column, or null. */
  readonly currentFolderId: string | null;
  /** The library's filters: the unsorted view and the owner are filters. */
  readonly filters: RepoFilters;
  readonly onOpenFolder: (id: string) => void;
  readonly onShowUnsorted: () => void;
  readonly onSelectOwner: (login: string) => void;
}

export function FolderSidebar(props: FolderSidebarProps): ReactElement {
  throw new Error(`not implemented: ${String(props.currentFolderId)}`);
}
