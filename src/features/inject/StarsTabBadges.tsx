// The badge under each repository of the viewer's stars tab (T7.08, T7.15, FR-12, GitHubInject
// #2): tags, the note preview, the link count, the follow-up date and the star date. Security
// review M1: only the viewer's own tab asks for summaries. T7.24: a repository that is only saved
// in the extension (not starred) gets no badge here.
import type { ReactElement } from 'react';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';
import { useT } from '@/shared/i18n/use-t';
import { SummaryParts } from './SummaryParts';

/** Whether the stars tab shows a badge for this summary. */
export function shownOnStarsTab(summary: AnnotationSummary): boolean {
  return summary.sources.starred;
}

export interface BadgeProps {
  readonly summary: AnnotationSummary;
}

/** The row of one card; both tabs share it. */
export function BadgeRow({ summary }: BadgeProps): ReactElement {
  const { t } = useT();
  return (
    <div
      className="ro-row"
      role="group"
      aria-label={t('inject.badge.label', { name: summary.fullName })}
    >
      <span className="ro-mark" aria-hidden="true" />
      <SummaryParts summary={summary} />
    </div>
  );
}

export function StarsTabBadges({ summary }: BadgeProps): ReactElement {
  return <BadgeRow summary={summary} />;
}
