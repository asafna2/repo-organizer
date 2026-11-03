// The head of the library (Main.dc.html): the kicker, the view's title with the number of repos
// shown, and a line that says what the view holds.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { SCOPE_TEXT, type LibraryScope } from './library-scopes';

export interface LibraryHeadProps {
  readonly scope: LibraryScope | null;
  readonly count: number;
}

export function LibraryHead({ scope, count }: LibraryHeadProps): ReactElement {
  const { t } = useT();
  const text = SCOPE_TEXT[scope ?? 'custom'];
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
        {t('nav.library')}
      </span>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1 className="font-display text-[clamp(40px,5vw,56px)] leading-[1.05] tracking-[-0.01em] [overflow-wrap:anywhere]">
          {t(text.title)}
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      <p className="max-w-[64ch] text-base text-ink2">{t(text.body)}</p>
    </div>
  );
}
