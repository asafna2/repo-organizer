// T2.15, FR-09: the sort of Phase 2 (starred date, last update, name, stars), the follow-up date
// of Phase 5, and its direction. Choosing a key starts it in its natural direction; the button
// reverses it. D64, review R: in the new look the sort's icon is drawn once, on that button.
import { useId, type ReactElement } from 'react';
import { SORT_KEYS, defaultDirection, type RepoSort, type SortKey } from '@/features/search/sort';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { ChevronIcon, SortIcon } from '@/shared/ui/icons';

export interface SortMenuProps {
  readonly sort: RepoSort;
  readonly onChange: (sort: RepoSort) => void;
  /** D64: the new look's chip, its label shown. */
  readonly variant?: 'new';
}

const CLASSES = {
  original: {
    box: 'flex flex-none border-2 border-frame',
    field: 'contents',
    select: 'min-h-[46px] cursor-pointer bg-bg px-3 font-medium text-ink',
    reverse:
      'inline-flex min-h-[46px] min-w-11 cursor-pointer items-center justify-center border-s-2 border-frame bg-bg text-ink aria-pressed:bg-inv aria-pressed:text-inv',
  },
  new: {
    box: 'rn-chip rn-sort',
    field: 'rn-sort-label',
    select: 'rn-select',
    reverse: 'rn-sort-reverse',
  },
} as const;

const LABELS: Readonly<Record<SortKey, MessageKey>> = {
  starred: 'sort.starred',
  pushed: 'sort.pushed',
  name: 'sort.name',
  stars: 'sort.stars',
  due: 'sort.due',
};

function sortKey(value: string): SortKey | null {
  return SORT_KEYS.find((key) => key === value) ?? null;
}

export function SortMenu({ sort, onChange, variant }: SortMenuProps): ReactElement {
  const { t } = useT();
  const classes = CLASSES[variant ?? 'original'];
  const id = useId();
  const reversed = sort.direction !== defaultDirection(sort.key);
  return (
    <div className={classes.box}>
      <label htmlFor={id} className={classes.field}>
        <span className="sr-only">{t('sort.label')}</span>
        {variant === 'new' ? (
          <span aria-hidden="true" className="rn-sort-text">
            {t('look.bar.sort')}
          </span>
        ) : null}
      </label>
      <select
        id={id}
        value={sort.key}
        onChange={(event) => {
          const key = sortKey(event.target.value);
          if (key !== null) {
            onChange({ key, direction: defaultDirection(key) });
          }
        }}
        className={classes.select}
      >
        {SORT_KEYS.map((key) => (
          <option key={key} value={key}>
            {t(LABELS[key])}
          </option>
        ))}
      </select>
      {variant === 'new' ? <ChevronIcon className="rn-select-chev" /> : null}
      <button
        type="button"
        aria-pressed={reversed}
        onClick={() => {
          onChange({ ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' });
        }}
        className={classes.reverse}
      >
        <SortIcon className="size-[17px]" />
        <span className="sr-only">{t('sort.reverse')}</span>
      </button>
    </div>
  );
}
