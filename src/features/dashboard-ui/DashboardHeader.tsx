// The header of every dashboard route (Main.dc.html): the brand, the sync status when a token is
// connected, the theme switch (on the settings route the page has its own), the language toggle
// and the way to the settings and back to the library. Also the footer. D64: the switch between
// the looks, beside the theme.
import type { ReactElement, ReactNode } from 'react';
import { browser } from 'wxt/browser';
import { isSettingsRoute } from '@/features/settings/settings-routes';
import { nextLocale } from '@/shared/i18n/locale';
import { useT } from '@/shared/i18n/use-t';
import { BrandMark } from '@/shared/ui/BrandMark';
import { ArrowIcon, SettingsIcon } from '@/shared/ui/icons';
import type { Look } from '@/shared/ui/look/look';
import { LookSwitch } from '@/shared/ui/look/LookSwitch';
import type { ThemeSetting } from '@/shared/ui/theme/theme';
import { ThemeSwitch } from '@/shared/ui/theme/ThemeSwitch';

export interface DashboardHeaderProps {
  readonly route: string;
  readonly theme: ThemeSetting;
  readonly onThemeChange: (next: ThemeSetting) => void;
  readonly onToggleLocale: () => void;
  /** The sync status, shown only when a token is connected. */
  readonly status?: ReactNode;
  /** D64: the look of the pages, and its switch; left out, the header has no switch. */
  readonly look?: Look;
  readonly onLookChange?: (look: Look) => void;
}

const SQUARE =
  'inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 border-2 border-frame bg-bg px-2.5 text-sm font-extrabold text-ink';

export function DashboardHeader(props: DashboardHeaderProps): ReactElement {
  const { route, theme, onThemeChange, onToggleLocale, status } = props;
  const { t, locale } = useT();
  const onSettings = isSettingsRoute(route);
  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b-[3px] border-frame px-7 py-3.5">
      <div className="flex flex-none items-center gap-3">
        <BrandMark />
        <div className="flex flex-col leading-tight">
          <span className="font-display text-[21px]">{t('app.shortName')}</span>
          <span className="text-[13px] text-ink2">{t('app.tagline')}</span>
        </div>
      </div>
      <span className="min-w-0 flex-1" />
      {status}
      <div className="flex flex-none flex-wrap items-center gap-2">
        {onSettings ? null : <ThemeSwitch value={theme} onChange={onThemeChange} />}
        {props.look === undefined || props.onLookChange === undefined ? null : (
          <LookSwitch
            look={props.look}
            onChange={props.onLookChange}
            place="header"
            className={SQUARE}
          />
        )}
        {/* The name starts with the visible label (WCAG 2.5.3). Only the label is in the target
            language; the explanation for screen readers is in the current one. */}
        <button type="button" onClick={onToggleLocale} className={SQUARE}>
          <span lang={nextLocale(locale)}>{t('language.toggle.label')}</span>{' '}
          <span className="sr-only">{t('language.toggle.aria')}</span>
        </button>
        {/* "Back to the library" points back, to the start of the reading direction (T7.28). */}
        <a href={onSettings ? '#/' : '#/settings'} className={SQUARE}>
          {onSettings ? <ArrowIcon className="size-[18px] rtl:-scale-x-100" /> : <SettingsIcon />}
          <span className="sr-only">{t(onSettings ? 'header.library' : 'header.settings')}</span>
        </a>
      </div>
    </header>
  );
}

export function DashboardFooter(): ReactElement {
  const { t } = useT();
  const { version } = browser.runtime.getManifest();
  return (
    // Code review L9: one line is exactly --ro-footer-h tall, which the details column leaves free.
    <footer className="flex min-h-(--ro-footer-h) flex-wrap items-center gap-x-6 gap-y-1 border-t border-line px-7 py-2 text-[13px] text-ink2">
      <p>{t('app.privacy')}</p>
      <p className="ms-auto">{t('app.version', { version })}</p>
    </footer>
  );
}
