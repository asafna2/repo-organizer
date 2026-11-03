// Main.dc.html: the folder of a repository on its card.
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface FolderChipProps {
  readonly repo: RepoView;
  /** A compact row shows nothing for a repository in no folder. */
  readonly variant?: 'card' | 'row';
}

export function FolderChip(props: FolderChipProps): ReactElement | null {
  throw new Error(`not implemented: ${String(props.repo.id)}`);
}
