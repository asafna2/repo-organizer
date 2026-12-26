// T2.15, FR-09: the Phase 2 filters that need no user data: language, forks, archived, private
// and removed from GitHub (hidden by default, PRD 3.5). Native selects keep them keyboard and
// screen reader friendly; the source (starred or mine) lives in the sidebar's library views.
// Phase 5 adds the follow-up filter after the language (T5.07).
import { useId, type ReactElement, type ReactNode } from 'react';
import { CheckForksButton } from '@/features/forks/CheckForksButton';
import { DUE_FILTERS, type DueFilter } from '@/features/search/due-filter';
import {
  TRI_STATES,
  type LanguageFacet,
  type RepoFilters,
  type TriState,
} from '@/features/search/filters';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';

export interface FilterBarProps {
  readonly filters: RepoFilters;
  readonly languages: readonly LanguageFacet[];
  /** Whether anything (a filter or the search) differs from the defaults. */
  readonly canClear: boolean;
  readonly onChange: (filters: RepoFilters) => void;
  readonly onClear: () => void;
  /** Whether a Lists snapshot exists, so 'not in any GitHub list' means something. */
  readonly listsKnown?: boolean;
  /** Round 3 (the user's item 17): whether any fork status is known. */
  readonly forksKnown?: boolean;
}

type TriFilter = 'fork' | 'archived' | 'private' | 'gone';

const TRI_FILTERS: readonly (readonly [TriFilter, MessageKey])[] = [
  ['fork', 'filters.fork'],
  ['archived', 'filters.archived'],
  ['private', 'filters.private'],
  ['gone', 'filters.gone'],
];

const TRI_LABELS: Readonly<Record<TriState, MessageKey>> = {
  any: 'filters.tri.any',
  only: 'filters.tri.only',
  exclude: 'filters.tri.exclude',
};

const SELECT =
  'min-h-11 border-2 border-frame bg-bg px-2.5 text-sm font-medium text-ink cursor-pointer';

function triState(value: string): TriState | null {
  return TRI_STATES.find((state) => state === value) ?? null;
}

interface FieldProps {
  readonly label: string;
  readonly name: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly children: ReactNode;
}

function SelectField({ label, name, value, onChange, children }: FieldProps): ReactElement {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[12.5px] font-bold text-ink2">
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className={SELECT}
      >
        {children}
      </select>
    </div>
  );
}

function withTriState(filters: RepoFilters, name: TriFilter, state: TriState): RepoFilters {
  return { ...filters, [name]: state };
}

/**
 * Phase 4 review M6: 'not in any GitHub list' (T4.10), a checkbox shown once a Lists snapshot
 * exists, and while the hash has it on, so a shared link never hides repositories without a way
 * to turn it off.
 */
function NotInListField({ filters, onChange }: FilterBarProps): ReactElement {
  const { t } = useT();
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-2">
      <input
        id={id}
        type="checkbox"
        checked={filters.notInList}
        onChange={(event) => {
          onChange({ ...filters, notInList: event.target.checked });
        }}
        className="size-[18px] cursor-pointer"
      />
      <label htmlFor={id} className="cursor-pointer text-sm font-bold">
        {t('filters.notInList')}
      </label>
    </div>
  );
}

/**
 * Round 3 (the user's item 17): "Forks behind their upstream", shown once a fork status is known
 * and while the hash has it on, like the Lists filter; "Check all forks now" beside it.
 */
function ForkBehindField({ filters, onChange }: FilterBarProps): ReactElement {
  const { t } = useT();
  const id = useId();
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <input
        id={id}
        type="checkbox"
        checked={filters.forkBehind}
        onChange={(event) => {
          onChange({ ...filters, forkBehind: event.target.checked });
        }}
        className="size-[18px] cursor-pointer"
      />
      <label htmlFor={id} className="cursor-pointer text-sm font-bold">
        {t('filters.forkBehind')}
      </label>
      <CheckForksButton
        labelKey="fork.checkAll"
        className="min-h-11 cursor-pointer px-2 text-sm font-bold text-ink underline underline-offset-3 disabled:cursor-default disabled:opacity-60"
      />
    </div>
  );
}

/**
 * One language at a time (FR-09); a hash with several shows the first one here. A language from
 * the hash that no repository has is offered with a zero count, so the select shows the filter
 * that applies instead of "All languages" (review L10).
 */
export function withSelected(languages: readonly LanguageFacet[], selected: string | undefined) {
  return selected === undefined || languages.some(({ language }) => language === selected)
    ? languages
    : [...languages, { language: selected, count: 0 }];
}

function LanguageField({ filters, languages, onChange }: FilterBarProps): ReactElement {
  const { t } = useT();
  const offered = withSelected(languages, filters.languages[0]);
  return (
    <SelectField
      label={t('filters.language')}
      name="language"
      value={filters.languages[0] ?? ''}
      onChange={(language) => {
        onChange({ ...filters, languages: language === '' ? [] : [language] });
      }}
    >
      <option value="">{t('filters.language.any')}</option>
      {offered.map(({ language, count }) => (
        <option key={language} value={language}>
          {t('filters.language.option', { language, count })}
        </option>
      ))}
    </SelectField>
  );
}

const DUE_LABELS: Readonly<Record<DueFilter, MessageKey>> = {
  any: 'filters.due.any',
  scheduled: 'filters.due.scheduled',
  overdue: 'filters.due.overdue',
  today: 'filters.due.today',
  week: 'filters.due.week',
  later: 'filters.due.later',
  none: 'filters.due.none',
};

/** Phase 5 (T5.07, FR-09): the follow-up dates, overdue among them, on the fire time. */
function DueField({ filters, onChange }: FilterBarProps): ReactElement {
  const { t } = useT();
  return (
    <SelectField
      label={t('filters.due')}
      name="due"
      value={filters.due}
      onChange={(value) => {
        const due = DUE_FILTERS.find((filter) => filter === value);
        if (due !== undefined) {
          onChange({ ...filters, due });
        }
      }}
    >
      {DUE_FILTERS.map((filter) => (
        <option key={filter} value={filter}>
          {t(DUE_LABELS[filter])}
        </option>
      ))}
    </SelectField>
  );
}

export function FilterBar(props: FilterBarProps): ReactElement {
  const { filters, onChange } = props;
  const { t } = useT();
  return (
    <div role="group" aria-label={t('filters.label')} className="flex flex-wrap items-end gap-3">
      <LanguageField {...props} />
      <DueField {...props} />
      {TRI_FILTERS.map(([name, label]) => (
        <SelectField
          key={name}
          label={t(label)}
          name={name}
          value={filters[name]}
          onChange={(value) => {
            const state = triState(value);
            if (state !== null) {
              onChange(withTriState(filters, name, state));
            }
          }}
        >
          {TRI_STATES.map((state) => (
            <option key={state} value={state}>
              {t(TRI_LABELS[state])}
            </option>
          ))}
        </SelectField>
      ))}
      {props.listsKnown === true || filters.notInList ? <NotInListField {...props} /> : null}
      {props.forksKnown === true || filters.forkBehind ? <ForkBehindField {...props} /> : null}
      {props.canClear ? (
        <button
          type="button"
          onClick={props.onClear}
          className="min-h-11 cursor-pointer px-2 text-sm font-bold text-ink underline underline-offset-3"
        >
          {t('filters.clear')}
        </button>
      ) : null}
    </div>
  );
}
