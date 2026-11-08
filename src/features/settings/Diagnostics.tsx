// T7.09 (PRD Phase 7 step 8, R32): the Diagnostics screen. When a github.com page changed and the
// injection could not find its anchor (the list of repositories, a repository's title, the page
// content, or GitHub's color mode), the page stayed as it was and the content script reported it;
// this lists each problem with its surface, how often it was seen and when last, never a URL.
// Code review M4: Clear leaves with the list, so the focus moves to the message that replaces it.
import { useEffect, useId, useMemo, useState, type ReactElement } from 'react';
import {
  createInjectDiagnosticsStore,
  type InjectDiagnostic,
  type InjectDiagnosticsStore,
} from '@/features/inject/inject-settings';
import { useFocusReturn } from '@/shared/hooks/use-focus-return';
import { useT } from '@/shared/i18n/use-t';

export interface DiagnosticsProps {
  readonly store?: InjectDiagnosticsStore;
}

function useDiagnostics(store: InjectDiagnosticsStore) {
  const [list, setList] = useState<readonly InjectDiagnostic[] | null>(null);
  useEffect(() => {
    let live = true;
    void store.list().then((items) => {
      if (live) {
        setList(items);
      }
    });
    return () => {
      live = false;
    };
  }, [store]);
  const clear = async (): Promise<void> => {
    await store.clear();
    setList([]);
  };
  return { list, clear };
}

function DiagnosticRow({ entry }: { readonly entry: InjectDiagnostic }): ReactElement {
  const { t, locale } = useT();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    Date.parse(entry.lastAt),
  );
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-3">
      <span className="font-bold">{t(`settings.diagnostics.surface.${entry.surface}`)}</span>
      <span>{t(`settings.diagnostics.anchor.${entry.anchor}`)}</span>
      {entry.property === undefined ? null : (
        <span className="text-sm">
          {t('settings.diagnostics.property', { property: entry.property })}
        </span>
      )}
      <span className="text-sm text-ink2">
        {t('settings.diagnostics.seen', { count: entry.count, date })}
      </span>
    </li>
  );
}

export function Diagnostics({ store }: DiagnosticsProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const diagnostics = useMemo(() => store ?? createInjectDiagnosticsStore(), [store]);
  const { list, clear } = useDiagnostics(diagnostics);
  const [none, focusNoneLater] = useFocusReturn<HTMLParagraphElement>();
  const clearAll = async (): Promise<void> => {
    focusNoneLater();
    await clear();
  };
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('settings.diagnostics.title')}
      </h2>
      <p className="text-ink2">{t('settings.diagnostics.intro')}</p>
      {list === null ? null : list.length === 0 ? (
        <p ref={none} tabIndex={-1} className="focus-visible:outline-none">
          {t('settings.diagnostics.none')}
        </p>
      ) : (
        <>
          <ul aria-labelledby={titleId} className="flex flex-col">
            {list.map((entry) => (
              <DiagnosticRow
                key={`${entry.surface}|${entry.reason}|${entry.anchor}|${entry.property ?? ''}`}
                entry={entry}
              />
            ))}
          </ul>
          <button
            type="button"
            className="self-start border-2 border-frame px-3 py-1.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame"
            onClick={() => void clearAll()}
          >
            {t('settings.diagnostics.clear')}
          </button>
        </>
      )}
    </section>
  );
}
