// T5.07: the follow-up view at #/due (stub until the implementation).
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import type { FollowUp } from '@/shared/db/types';

export interface DueViewProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** Every open follow-up, by repository (a repository may be missing from the views). */
  readonly followUps: ReadonlyMap<number, FollowUp>;
  readonly now: number;
  readonly openId: number | null;
  readonly onOpen: (id: number) => void;
  /** The user data could not be read, so the follow-ups are unknown. */
  readonly userDataFailed?: boolean;
}

export function DueView(props: DueViewProps): ReactElement {
  throw new Error(`not implemented: ${String(props.now)}`);
}
