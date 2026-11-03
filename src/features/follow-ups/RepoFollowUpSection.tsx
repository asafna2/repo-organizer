// T5.07: the follow-up section of the details pane (stub until the implementation).
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface RepoFollowUpSectionProps {
  readonly repo: RepoView;
  readonly now: number;
}

export function RepoFollowUpSection(props: RepoFollowUpSectionProps): ReactElement {
  throw new Error(`not implemented: ${String(props.repo.id)}`);
}
