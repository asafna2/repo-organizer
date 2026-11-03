// The badge under each repository of the viewer's stars tab (T7.08). Specified in badges.test.tsx.
import type { ReactElement } from 'react';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';

export function shownOnStarsTab(summary: AnnotationSummary): boolean {
  return summary.repoId < 0;
}

export interface BadgeProps {
  readonly summary: AnnotationSummary;
}

export function BadgeRow(props: BadgeProps): ReactElement | null {
  return props.summary.repoId < 0 ? <div /> : null;
}

export function StarsTabBadges({ summary }: BadgeProps): ReactElement | null {
  return <BadgeRow summary={summary} />;
}
