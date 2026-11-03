// T5.07: the follow-up date on a card and a row (stub until the implementation).
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface DueChipProps {
  readonly repo: RepoView;
  readonly now: number;
  /** The zone the days are counted in; the browser's by default. */
  readonly timeZone?: string;
  /** The smaller chip of a compact row. */
  readonly compact?: boolean;
}

export function DueChip(props: DueChipProps): ReactElement | null {
  throw new Error(`not implemented: ${String(props.repo.id)}`);
}
