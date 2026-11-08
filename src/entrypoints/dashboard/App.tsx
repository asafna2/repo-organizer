import { useState, type ReactElement } from 'react';
import { DEFAULT_LOCALE, nextLocale, type Locale } from '@/shared/i18n/locale';
import { useDocumentLocale } from '@/shared/i18n/use-document-locale';
import { I18nProvider } from '@/shared/i18n/use-t';
import { DEFAULT_THEME_SETTING, type ThemeSetting } from '@/shared/ui/theme/theme';
import { useTheme } from '@/shared/ui/theme/use-theme';
import { DashboardFooter, DashboardHeader } from './DashboardChrome';
import { DemoScreen } from './DemoScreen';

// T1.11, T1.17: the dashboard demo screen in the Catalog style. The language and the theme stay
// in memory until the settings store arrives (T2.19).
export function App(): ReactElement {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [theme, setTheme] = useState<ThemeSetting>(DEFAULT_THEME_SETTING);
  useDocumentLocale(locale);
  useTheme(theme);

  return (
    <I18nProvider locale={locale}>
      <div className="flex min-h-screen flex-col bg-bg text-ink">
        <DashboardHeader
          theme={theme}
          onThemeChange={setTheme}
          onToggleLocale={() => {
            setLocale(nextLocale);
          }}
        />
        <DemoScreen />
        <DashboardFooter />
      </div>
    </I18nProvider>
  );
}
