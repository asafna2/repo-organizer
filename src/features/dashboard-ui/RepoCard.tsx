import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface RepoCardProps {
  readonly repo: RepoView;
  readonly current: boolean;
  readonly now: number;
}

export function RepoCard(props: RepoCardProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
