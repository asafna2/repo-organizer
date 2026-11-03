import type { ReactElement } from 'react';
import type { RepoSort } from '@/features/search/sort';

export interface SortMenuProps {
  readonly sort: RepoSort;
  readonly onChange: (sort: RepoSort) => void;
}

export function SortMenu(props: SortMenuProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
