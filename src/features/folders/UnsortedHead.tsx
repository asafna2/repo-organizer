// T4.07, FR-07 (Main.dc.html): the head of the unsorted view, the library with the unsorted
// filter: the kicker, the title with the number of repositories in the queue, and what the queue
// holds, and the way into the triage queue (T4.08).
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon } from '@/shared/ui/icons';

export interface UnsortedHeadProps {
  readonly count: number;
  /** Opens the triage queue (#/unsorted). */
  readonly onStartTriage: () => void;
}

export function UnsortedHead({ count, onStartTriage }: UnsortedHeadProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
        {t('unsorted.kicker')}
      </span>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1 className="font-display text-[clamp(40px,5vw,56px)] leading-[1.05] tracking-[-0.01em]">
          {t('head.unsorted.title')}
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      <p className="max-w-[64ch] text-base text-ink2">{t('head.unsorted.body')}</p>
      {count === 0 ? null : (
        <button
          type="button"
          onClick={onStartTriage}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 self-start bg-inv px-[18px] font-bold text-inv"
        >
          <span>{t('triage.start')}</span>
          <ArrowIcon className="size-[18px] ltr:rotate-180" />
        </button>
      )}
    </div>
  );
}
