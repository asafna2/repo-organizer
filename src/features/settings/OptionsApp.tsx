// T2.19: the browser's options page shows the same settings as the dashboard's settings route.
// Both pages follow settings.v1, so a theme chosen on one applies at once on the other. Routes of
// the dashboard (connecting a token) open there. Review L: a switch of the look is said here too,
// and the focus follows it (LookAnnouncer), as on the dashboard.
import type { ReactElement } from 'react';
import { browser } from 'wxt/browser';
import { DASHBOARD_PATH } from '@/shared/navigation/open-dashboard';
import { useDocumentLocale } from '@/shared/i18n/use-document-locale';
import { I18nProvider, useT } from '@/shared/i18n/use-t';
import { BrandMark } from '@/shared/ui/BrandMark';
import { LookAnnouncer } from '@/shared/ui/look/LookAnnouncer';
import { useLook } from '@/shared/ui/look/use-look';
import { useTheme } from '@/shared/ui/theme/use-theme';
import type { MessageKey } from '@/shared/i18n/en';
import type { Settings, SettingsPatch } from './settings-schema';
import { SettingsPage } from './SettingsPage';
import { SettingsSaveError } from './SettingsSaveError';
import { useSettings } from './use-settings';

function dashboardUrl(route = '/'): string {
  return `${browser.runtime.getURL(DASHBOARD_PATH)}#${route}`;
}

function OptionsShell({
  settings,
  update,
  error,
}: {
  readonly settings: Settings;
  readonly update: (patch: SettingsPatch) => void;
  readonly error: MessageKey | null;
}): ReactElement {
  const { t } = useT();
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <header className="flex flex-wrap items-center gap-3 border-b-[3px] border-frame px-7 py-3.5">
        <BrandMark />
        <span className="font-display text-[21px]">{t('app.shortName')}</span>
        <a
          href={dashboardUrl()}
          className="ms-auto inline-flex min-h-11 items-center bg-inv px-4 font-bold text-inv"
        >
          {t('settings.openDashboard')}
        </a>
      </header>
      <SettingsSaveError error={error} />
      <SettingsPage
        settings={settings}
        onChange={update}
        onNavigate={(route) => {
          window.location.assign(dashboardUrl(route));
        }}
      />
    </div>
  );
}

export function OptionsApp(): ReactElement | null {
  const { settings, ready, error, update } = useSettings();
  useDocumentLocale(settings.locale);
  useTheme(settings.theme);
  useLook(settings.look);
  if (!ready) {
    return null;
  }
  return (
    <I18nProvider locale={settings.locale}>
      <OptionsShell settings={settings} update={update} error={error} />
      <LookAnnouncer look={settings.look} />
    </I18nProvider>
  );
}
