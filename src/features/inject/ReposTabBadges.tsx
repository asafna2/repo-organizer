// The badge under each repository of the viewer's repositories tab (T7.08). Specified in
// badges.test.tsx.
import type { ReactElement } from 'react';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';
import { BadgeRow, type BadgeProps } from './StarsTabBadges';

export function shownOnReposTab(summary: AnnotationSummary): boolean {
  return summary.repoId < 0;
}

export function ReposTabBadges({ summary }: BadgeProps): ReactElement | null {
  return <BadgeRow summary={summary} />;
}
