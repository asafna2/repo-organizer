// T5.07 (Main.dc.html, "Views"): the follow-up view's entry in the sidebar, after "Unsorted". It
// counts the repositories with an open follow-up (dueCounts) and, when some are overdue, says how
// many on the danger fill. Pressed while the view at #/due is open; the count then takes the
// active state's highlight (D50), like the other views.
import { useMemo, type ReactElement } from 'react';
import { SIDEBAR_BUTTON } from '@/features/folders/folder-ui';
import { dueCounts } from '@/features/search/due-filter';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { useFollowUpServices } from './follow-up-services';

export interface DueNavEntryProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  readonly now: number;
  readonly pressed: boolean;
  readonly onShow: () => void;
}

export function DueNavEntry({ views, now, pressed, onShow }: DueNavEntryProps): ReactElement {
  const { t } = useT();
  const { timeZone } = useFollowUpServices();
  const counts = useMemo(() => dueCounts(views ?? [], { now, timeZone }), [views, now, timeZone]);
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-state={pressed ? 'active' : undefined}
      onClick={onShow}
      className={SIDEBAR_BUTTON}
    >
      <span className="flex-auto">{t('nav.due')}</span>
      {counts.overdue > 0 ? (
        <span className="inline-flex h-[22px] flex-none items-center bg-danger px-[7px] text-xs font-bold text-on-danger">
          {t('nav.due.overdue', { count: counts.overdue })}
        </span>
      ) : null}
      <span data-hl="active" className="px-1.5 font-mono text-[13px] font-bold">
        {counts.scheduled}
      </span>
    </button>
  );
}
