// The bulk bar of the library (FR-10, T6.08, Main.dc.html): while repositories are selected it
// counts them, offers the bulk actions and clears the selection, and says that every action shows
// a preview first and can be undone, with the selection keys. The actions come in as children.
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { CloseIcon } from '@/shared/ui/icons';

export interface BulkBarProps {
  readonly count: number;
  readonly onClear: () => void;
  /** The action buttons. */
  readonly children?: ReactNode;
}

export function BulkBar({ count, onClear, children }: BulkBarProps): ReactElement {
  const { t } = useT();
  return (
    <section
      aria-label={t('bulk.bar.label')}
      className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-2 border-frame bg-soft ps-4 pe-1.5 pt-1.5 pb-2.5"
    >
      <span className="font-bold">{t('bulk.selected', { count })}</span>
      <span className="flex-auto" />
      {children}
      <button
        type="button"
        onClick={onClear}
        className="inline-flex size-11 flex-none cursor-pointer items-center justify-center text-ink"
      >
        <CloseIcon className="size-4" />
        <span className="sr-only">{t('bulk.clear')}</span>
      </button>
      {/* The selection keys are the bulk area's: they show in selection mode (review M4). */}
      <p className="basis-full text-[13px] text-ink2">{t('bulk.hint')}</p>
    </section>
  );
}
