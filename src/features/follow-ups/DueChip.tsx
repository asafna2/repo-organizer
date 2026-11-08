// T5.07, D50 (Main.dc.html): the follow-up date of a repository on its card (the start of the
// bottom row) and on its compact row (next to the name). Due today is the only highlighted state:
// the chip enters it with data-due="today" and paints its own data-hl="due-today" part, so the
// highlight comes from states.css alone. Overdue takes the danger fill (white on red), later dates
// a plain frame. The eye reads the date next to a clock; assistive technology hears
// "Follow-up: <date>". Nothing shows without an open follow-up.
import { memo, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { ClockIcon } from '@/shared/ui/icons';
import { describeDue, type DueState } from './due-label';
import { useFollowUpServices } from './follow-up-services';

export interface DueChipProps {
  readonly repo: RepoView;
  readonly now: number;
  /** The zone the days are counted in; the browser's by default. */
  readonly timeZone?: string;
  /** The smaller chip of a compact row. */
  readonly compact?: boolean;
}

const TONES: Readonly<Record<DueState, string>> = {
  overdue: 'border-transparent bg-danger text-on-danger',
  today: 'border-sticker-ink',
  upcoming: 'border-frame bg-card text-ink',
};

/** The attributes of the due-today state; the other states take no highlight. */
export function dueStateAttributes(state: DueState) {
  return state === 'today' ? { 'data-due': 'today', 'data-hl': 'due-today' } : {};
}

export interface DueBadgeProps extends Omit<DueChipProps, 'repo'> {
  /** The fire time, in epoch milliseconds. */
  readonly fireAt: number;
}

/** The chip for a fire time (the follow-up view shows it without a RepoView too). */
export function DueBadge({ fireAt, now, timeZone, compact = false }: DueBadgeProps): ReactElement {
  const { t, locale } = useT();
  const services = useFollowUpServices();
  const zone = timeZone ?? services.timeZone;
  const { state, text } = describeDue(fireAt, { now, timeZone: zone, t, locale });
  const size = compact ? 'h-6 px-1.5 text-[12.5px]' : 'h-[26px] px-2 text-[13px]';
  return (
    <span
      data-follow-up=""
      {...dueStateAttributes(state)}
      className={`inline-flex min-w-0 flex-none items-center gap-1.5 border-[1.5px] font-bold whitespace-nowrap ${size} ${TONES[state]}`}
    >
      <ClockIcon className="size-3.5" />
      <span aria-hidden="true" className="truncate">
        {text}
      </span>
      <span className="sr-only">{t('followUps.chip', { when: text })}</span>
    </span>
  );
}

export const DueChip = memo(function DueChip({
  repo,
  ...props
}: DueChipProps): ReactElement | null {
  return repo.followUpAt === null ? null : <DueBadge fireAt={repo.followUpAt} {...props} />;
});
