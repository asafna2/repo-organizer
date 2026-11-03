import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface RepoRowProps {
  readonly repo: RepoView;
  readonly now: number;
}

export function RepoRow(props: RepoRowProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
