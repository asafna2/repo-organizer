// T2.16, T2.19, FR-15: the settings, on the dashboard's settings route and on the options page:
// the theme (D51), the dashboard view (D52), the interface language (D8), the GitHub account and
// the privacy statement. Each change applies at once and is saved in settings.v1. Phase 3 adds
// the tag manager (T3.09) and the backup panel: export and import (T3.13). D63 adds the forks
// section right after the appearance. Round 29: the page may open at the tags (`section`).
import { useId, type ReactElement, type ReactNode } from 'react';
import { ViewModeToggle } from '@/features/dashboard-ui/ViewModeToggle';
import { ExportImportPanel } from '@/features/export-import/ExportImportPanel';
import { TagManager } from '@/features/tags/TagManager';
import { LOCALES, type Locale } from '@/shared/i18n/locale';
import { useT } from '@/shared/i18n/use-t';
import { LookSwitch } from '@/shared/ui/look/LookSwitch';
import { ThemeSwitch } from '@/shared/ui/theme/ThemeSwitch';
import { GistSyncSection } from '@/features/gist-ui/GistSyncSection';
import { AccountSection } from './AccountSection';
import { Diagnostics } from './Diagnostics';
import { ForkSettings } from './ForkSettings';
import { InjectionSettings } from './InjectionSettings';
import { PrivacyStatement } from './PrivacyStatement';
import type { Settings, SettingsPatch } from './settings-schema';

export interface SettingsPageProps {
  readonly settings: Settings;
  readonly onChange: (patch: SettingsPatch) => void;
  readonly onNavigate: (route: string) => void;
  /** Round 29: the section the page opens at; its heading takes the focus at the top. */
  readonly section?: 'tags';
  /** D66: shows a tag in the library; only the dashboard gives it, and only then may a tag be imported. */
  readonly onShowTag?: (tagId: string) => void;
}

function Row({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line py-3">
      <span className="min-w-40 font-bold">{label}</span>
      {children}
    </div>
  );
}

/** Hebrew or English, each named in its own language. */
function LanguageSwitch({
  value,
  onChange,
}: {
  readonly value: Locale;
  readonly onChange: (locale: Locale) => void;
}): ReactElement {
  const { t } = useT();
  const name = useId();
  return (
    <fieldset className="flex border-2 border-frame">
      <legend className="sr-only">{t('settings.language')}</legend>
      {LOCALES.map((locale) => (
        <label
          key={locale}
          lang={locale}
          className="flex min-h-10 cursor-pointer items-center px-3 text-sm font-bold not-last:border-e-2 not-last:border-frame has-checked:bg-inv has-checked:text-inv has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-frame"
        >
          <input
            type="radio"
            name={name}
            value={locale}
            checked={value === locale}
            onChange={() => {
              onChange(locale);
            }}
            className="sr-only"
          />
          {t(locale === 'he' ? 'settings.language.he' : 'settings.language.en')}
        </label>
      ))}
    </fieldset>
  );
}

/** D64: the switch between the looks; it changes how the pages look, never the data. */
function LookRow({
  settings,
  onChange,
}: Pick<SettingsPageProps, 'settings' | 'onChange'>): ReactElement {
  const { t } = useT();
  return (
    <Row label={t('look.settings.label')}>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col items-start gap-2">
        <p className="max-w-[60ch] text-sm text-ink2">{t('look.settings.body')}</p>
        <LookSwitch
          look={settings.look}
          onChange={(look) => {
            onChange({ look });
          }}
          place="settings"
          className="inline-flex min-h-11 cursor-pointer items-center border-2 border-frame bg-bg px-3 text-sm font-bold text-ink"
        />
      </div>
    </Row>
  );
}

/** The theme, the look, the dashboard view and the language. */
function AppearanceSection({
  settings,
  onChange,
}: Pick<SettingsPageProps, 'settings' | 'onChange'>): ReactElement {
  const { t } = useT();
  const appearanceId = useId();
  return (
    <section aria-labelledby={appearanceId} className="flex flex-col">
      <h2 id={appearanceId} className="mb-2 font-display text-[26px]">
        {t('settings.appearance')}
      </h2>
      <Row label={t('theme.legend')}>
        <ThemeSwitch
          value={settings.theme}
          onChange={(theme) => {
            onChange({ theme });
          }}
        />
      </Row>
      <LookRow settings={settings} onChange={onChange} />
      <Row label={t('settings.listMode')}>
        <ViewModeToggle
          mode={settings.listMode}
          onChange={(listMode) => {
            onChange({ listMode });
          }}
        />
      </Row>
      <Row label={t('settings.language')}>
        <LanguageSwitch
          value={settings.locale}
          onChange={(locale) => {
            onChange({ locale });
          }}
        />
      </Row>
    </section>
  );
}

export function SettingsPage(props: SettingsPageProps): ReactElement {
  const { settings, onChange, onNavigate } = props;
  const { t } = useT();
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-10 px-7 py-10">
      <h1 className="font-display text-[44px] leading-[1.05]">{t('settings.title')}</h1>
      <AppearanceSection settings={settings} onChange={onChange} />
      <ForkSettings
        forkTags={settings.forkTags}
        onChange={(forkTags) => {
          onChange({ forkTags });
        }}
      />
      <AccountSection onNavigate={onNavigate} />
      <GistSyncSection onNavigate={onNavigate} />
      <TagManager
        focusOnOpen={props.section === 'tags'}
        {...(props.onShowTag === undefined ? {} : { onShowTag: props.onShowTag })}
      />
      <ExportImportPanel />
      <InjectionSettings />
      <Diagnostics />
      <PrivacyStatement />
    </main>
  );
}
