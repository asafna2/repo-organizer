// T2.15, D52: cards or the compact list. The current mode is inverted, not highlighted (the
// highlight is kept for its three states, D50); the choice is saved in settings.v1 (T2.19).
import type { ReactElement } from 'react';
import { LIST_MODES, type ListMode } from '@/features/settings/settings-schema';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { CardsIcon, ListIcon } from '@/shared/ui/icons';

export interface ViewModeToggleProps {
  readonly mode: ListMode;
  readonly onChange: (mode: ListMode) => void;
}

const LABELS: Readonly<Record<ListMode, MessageKey>> = {
  cards: 'view.cards',
  compact: 'view.compact',
};

export function ViewModeToggle({ mode, onChange }: ViewModeToggleProps): ReactElement {
  const { t } = useT();
  return (
    <div
      role="group"
      aria-label={t('view.label')}
      className="inline-flex flex-none border-2 border-frame"
    >
      {LIST_MODES.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={mode === option}
          onClick={() => {
            onChange(option);
          }}
          className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 bg-bg px-3.5 font-bold text-ink not-first:border-s-2 not-first:border-frame aria-pressed:bg-inv aria-pressed:text-inv"
        >
          {option === 'cards' ? <CardsIcon /> : <ListIcon />}
          <span>{t(LABELS[option])}</span>
        </button>
      ))}
    </div>
  );
}
