// The badge under each repository of the viewer's repositories tab (T7.08, T7.15, FR-12): the
// same row as the stars tab, for the repositories the viewer owns (or starred). A repository that
// is only saved in the extension gets none: the tab lists what the viewer owns on GitHub.
import type { ReactElement } from 'react';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';
import { BadgeRow, type BadgeProps } from './StarsTabBadges';

/** Whether the repositories tab shows a badge for this summary. */
export function shownOnReposTab(summary: AnnotationSummary): boolean {
  return summary.sources.owned || summary.sources.starred;
}

export function ReposTabBadges({ summary }: BadgeProps): ReactElement {
  return <BadgeRow summary={summary} />;
}
