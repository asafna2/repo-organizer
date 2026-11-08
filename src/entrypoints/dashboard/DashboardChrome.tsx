import type { ReactElement } from 'react';
import { browser } from 'wxt/browser';
import { nextLocale } from '@/shared/i18n/locale';
import { useT } from '@/shared/i18n/use-t';
import { BrandMark } from '@/shared/ui/BrandMark';
import type { ThemeSetting } from '@/shared/ui/theme/theme';
import { ThemeSwitch } from '@/shared/ui/theme/ThemeSwitch';

export interface DashboardHeaderProps {
  readonly theme: ThemeSetting;
  readonly onThemeChange: (next: ThemeSetting) => void;
  readonly onToggleLocale: () => void;
}

/** The header of Main.dc.html: brand, then the theme switch and the language toggle (D50). */
export function DashboardHeader({
  theme,
  onThemeChange,
  onToggleLocale,
}: DashboardHeaderProps): ReactElement {
  const { t, locale } = useT();

  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b-[3px] border-frame px-7 py-3.5">
      <div className="flex flex-none items-center gap-3">
        <BrandMark />
        <div className="flex flex-col leading-tight">
          <span className="font-display text-[21px]">{t('app.shortName')}</span>
          <span className="text-[13px] text-ink2">{t('app.tagline')}</span>
        </div>
      </div>
      <div className="ms-auto flex flex-none flex-wrap items-center gap-2">
        <ThemeSwitch value={theme} onChange={onThemeChange} />
        {/* The name starts with the visible label (WCAG 2.5.3). Only the label is in the target
            language; the explanation for screen readers is in the current one. */}
        <button
          type="button"
          onClick={onToggleLocale}
          className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center border-2 border-frame bg-bg px-2.5 text-sm font-extrabold text-ink"
        >
          <span lang={nextLocale(locale)}>{t('language.toggle.label')}</span>{' '}
          <span className="sr-only">{t('language.toggle.aria')}</span>
        </button>
      </div>
    </header>
  );
}

export function DashboardFooter(): ReactElement {
  const { t } = useT();
  const { version } = browser.runtime.getManifest();

  return (
    <footer className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-line px-7 py-4 text-[13px] text-ink2">
      <p>{t('app.privacy')}</p>
      <p className="ms-auto">{t('app.version', { version })}</p>
    </footer>
  );
}
