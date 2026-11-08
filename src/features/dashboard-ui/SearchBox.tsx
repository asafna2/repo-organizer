// T2.15, FR-09: the search field. It answers every keystroke at once and reports the text when
// typing pauses, so the query (and the URL hash) changes once per pause, not once per key. The
// report goes through the latest `onChange`, so a filter or sort chosen during the pause stays
// (review M1); the parent remounts the field to drop a pending report (clearing the search).
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { SearchIcon } from '@/shared/ui/icons';

export interface SearchBoxProps {
  readonly value: string;
  readonly onChange: (text: string) => void;
}

export const SEARCH_DELAY_MS = 250;

export function SearchBox({ value, onChange }: SearchBoxProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const report = useRef(onChange);

  useEffect(() => {
    report.current = onChange;
  });

  // A new value from outside (the filters were cleared, the back button) replaces the text.
  if (value !== shown) {
    setShown(value);
    setText(value);
  }

  // A change from outside also drops the report of text typed before it.
  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [value],
  );

  return (
    <div className="relative flex min-w-0 flex-[1_1_260px] items-center">
      <label htmlFor={id} className="sr-only">
        {t('search.label')}
      </label>
      <SearchIcon className="pointer-events-none absolute start-3.5 size-[19px]" />
      <input
        id={id}
        type="search"
        value={text}
        placeholder={t('search.placeholder')}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (timer.current !== null) {
            clearTimeout(timer.current);
          }
          timer.current = setTimeout(() => {
            report.current(next);
          }, SEARCH_DELAY_MS);
        }}
        className="min-h-[50px] w-full border-2 border-frame bg-bg ps-11 pe-3.5 text-base text-ink placeholder:text-ink3"
      />
    </div>
  );
}
