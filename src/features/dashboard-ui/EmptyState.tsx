// T2.15: what the list shows instead of repositories: while loading, before the first sync
// brought anything, and when the search or the filters match nothing (with a way out).
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';

export type EmptyKind = 'loading' | 'none' | 'no-results';

export interface EmptyStateProps {
  readonly kind: EmptyKind;
  readonly onClear: () => void;
}

const FRAME =
  'flex flex-col items-center gap-3 border-2 border-dashed border-frame px-5 py-14 text-center';

export function EmptyState({ kind, onClear }: EmptyStateProps): ReactElement {
  const { t } = useT();
  if (kind === 'loading') {
    return (
      <p role="status" className={`${FRAME} text-ink2`}>
        {t('empty.loading')}
      </p>
    );
  }
  const none = kind === 'none';
  return (
    <div className={FRAME}>
      <p className="font-display text-[26px]">{t(none ? 'empty.none.title' : 'empty.title')}</p>
      <p className="text-ink2">{t(none ? 'empty.none.body' : 'empty.body')}</p>
      {none ? null : (
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 cursor-pointer border-2 border-frame bg-bg px-4.5 font-bold text-ink"
        >
          {t('filters.clear')}
        </button>
      )}
    </div>
  );
}
