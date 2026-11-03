import { useState, type ReactElement } from 'react';
import { browser } from 'wxt/browser';
import { DEFAULT_LOCALE, nextLocale, type Locale } from '@/shared/i18n/locale';
import { useDocumentLocale } from '@/shared/i18n/use-document-locale';
import { I18nProvider, useT } from '@/shared/i18n/use-t';

interface PlaceholderProps {
  readonly onToggleLocale: () => void;
}

// Placeholder screen until the dashboard UI lands (T1.11, P2). Every text comes from i18n.
function DashboardPlaceholder({ onToggleLocale }: PlaceholderProps): ReactElement {
  const { t, locale } = useT();
  const { version } = browser.runtime.getManifest();

  return (
    <>
      <header>
        <h1>{t('app.name')}</h1>
        <p>{t('app.tagline')}</p>
        <button
          type="button"
          lang={nextLocale(locale)}
          aria-label={t('language.toggle.aria')}
          onClick={onToggleLocale}
        >
          {t('language.toggle.label')}
        </button>
      </header>
      <main>
        <h2>{t('dashboard.placeholder.title')}</h2>
        <p>{t('dashboard.placeholder.body')}</p>
        <p>{t('repos.count', { count: 0 })}</p>
      </main>
      <footer>
        <p>{t('app.privacy')}</p>
        <p>{t('app.version', { version })}</p>
      </footer>
    </>
  );
}

export function App(): ReactElement {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  useDocumentLocale(locale);

  return (
    <I18nProvider locale={locale}>
      <DashboardPlaceholder
        onToggleLocale={() => {
          setLocale(nextLocale);
        }}
      />
    </I18nProvider>
  );
}
