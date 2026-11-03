// T5.07 (Main.dc.html): the head of the follow-up view: the kicker, the title with the number of
// follow-ups, what the view holds, and whether a due follow-up can notify (ReminderNotice). The
// title takes the focus after an edit (DueView.tsx).
import type { ReactElement, RefObject } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ReminderNotice } from './ReminderNotice';

export interface DueHeadProps {
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly count: number;
}

export function DueHead({ heading, count }: DueHeadProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
        {t('due.kicker')}
      </span>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-display text-[clamp(40px,5vw,56px)] leading-[1.05] tracking-[-0.01em]"
        >
          {t('due.title')}
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      <p className="max-w-[64ch] text-base text-ink2">{t('due.body')}</p>
      <ReminderNotice focusAfterGrant={heading} />
    </div>
  );
}
