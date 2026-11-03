// T2.19 (PRD 3.4, D51, D52): the settings record in storage.local under `settings.v1`.
import type { MessageKey } from '@/shared/i18n/en';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locale';
import type { Result } from '@/shared/result';
import { DEFAULT_THEME_SETTING, type ThemeSetting } from '@/shared/ui/theme/theme';

export const SETTINGS_KEY = 'settings.v1';

export const LIST_MODES = ['cards', 'compact'] as const;
export type ListMode = (typeof LIST_MODES)[number];
export const DEFAULT_LIST_MODE: ListMode = 'cards';

export interface Settings {
  readonly locale: Locale;
  readonly theme: ThemeSetting;
  readonly listMode: ListMode;
}

export type SettingName = keyof Settings;
export type SettingsPatch = Partial<Settings>;

export const DEFAULT_SETTINGS: Settings = {
  locale: DEFAULT_LOCALE,
  theme: DEFAULT_THEME_SETTING,
  listMode: DEFAULT_LIST_MODE,
};

export interface ParsedSettings {
  readonly settings: Settings;
  readonly invalid: readonly SettingName[];
}

export function parseSettings(raw: unknown): ParsedSettings {
  throw new Error(`not implemented: ${typeof raw}`);
}

export function parseSettingsPatch(raw: unknown): Result<SettingsPatch, MessageKey> {
  throw new Error(`not implemented: ${typeof raw}`);
}
