// T4.20, FR-20: the owners part of the sidebar.
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface OwnersSectionProps {
  readonly views: readonly RepoView[] | null;
  /** The owner the library is filtered by, or null. */
  readonly current: string | null;
  readonly onSelect: (login: string) => void;
}

export function OwnersSection(props: OwnersSectionProps): ReactElement {
  throw new Error(`not implemented: ${String(props.current)}`);
}
