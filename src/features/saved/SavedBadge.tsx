// T3.25, FR-19: the bookmark of a repository saved in the extension, on its card and its row.
import type { ReactElement } from 'react';

export interface SavedBadgeProps {
  readonly className?: string;
}

export function SavedBadge(props: SavedBadgeProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
