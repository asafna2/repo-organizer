// T3.25, FR-19: in the details pane, "star on GitHub" for a repository saved in the extension, and
// "save in the extension" for one that is gone.
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface StarActionProps {
  readonly repo: RepoView;
}

export function StarAction(props: StarActionProps): ReactElement | null {
  throw new Error(`not implemented: ${typeof props}`);
}
