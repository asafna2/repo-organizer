// The sidebar of the dashboard (Main.dc.html): the library views with their counts, and the
// privacy note. The current view is inverted and its count takes the highlight as the active
// state (D50). Later phases add sections below the library: tags (P3), folders and owners (P4),
// the unsorted queue (P4) and follow-ups (P5).
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { LIBRARY_SCOPES, SCOPE_TEXT, type LibraryScope } from './library-scopes';

export interface LibraryNavProps {
  readonly current: LibraryScope | null;
  readonly counts: Readonly<Record<LibraryScope, number>>;
  readonly onSelect: (scope: LibraryScope) => void;
  /** Below the library views: saving a repository by name (T3.26). */
  readonly children?: ReactNode;
}

export function LibraryNav({ current, counts, onSelect, children }: LibraryNavProps): ReactElement {
  const { t } = useT();
  return (
    <aside
      aria-label={t('sidebar.label')}
      className="flex flex-[1_1_250px] flex-col gap-6 border-e-2 border-frame pb-7"
    >
      <nav aria-label={t('nav.label')} className="flex flex-col border-b border-line">
        <span className="px-5 pt-[18px] pb-2 font-display text-[15px]">{t('nav.library')}</span>
        {LIBRARY_SCOPES.map((scope) => {
          const active = scope === current;
          const label = SCOPE_TEXT[scope].nav;
          return (
            <button
              key={scope}
              type="button"
              aria-pressed={active}
              data-state={active ? 'active' : undefined}
              onClick={() => {
                onSelect(scope);
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 border-t border-line px-5 text-start font-medium text-ink aria-pressed:bg-inv aria-pressed:font-bold aria-pressed:text-inv"
            >
              <span className="flex-auto">{label === undefined ? null : t(label)}</span>
              <span data-hl="active" className="px-1.5 font-mono text-[13px] font-bold">
                {counts[scope]}
              </span>
            </button>
          );
        })}
      </nav>
      {children}
      <div className="mx-4 flex flex-col gap-1.5 bg-inv px-[18px] py-4 text-inv">
        <p className="text-[13.5px] leading-[1.55]">{t('app.privacy')}</p>
      </div>
    </aside>
  );
}
