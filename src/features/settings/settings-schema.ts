// T2.19 (PRD 3.4, D51, D52): the settings record in storage.local under `settings.v1`: the
// interface language (D8), the theme (light, dark or system; default system) and the dashboard
// list mode (cards or compact rows; default cards). Later phases add their own fields: D63 adds
// `forkTags`, whether the user's own forks show their original's tags (on by default, so a record
// from before it reads as on); D64 adds `look`, the new design or the original one (the new look
// by default, so a record from before it reads as new). Storage is untrusted: each field is read
// on its own, so one bad value falls back to its default and the others survive; the caller logs
// which fields fell back (never their values).
import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/shared/i18n/locale';
import { err, ok, type Result } from '@/shared/result';
import { DEFAULT_LOOK, LOOKS, type Look } from '@/shared/ui/look/look';
import { DEFAULT_THEME_SETTING, THEME_SETTINGS, type ThemeSetting } from '@/shared/ui/theme/theme';

export const SETTINGS_KEY = 'settings.v1';

export const LIST_MODES = ['cards', 'compact'] as const;
export type ListMode = (typeof LIST_MODES)[number];
export const DEFAULT_LIST_MODE: ListMode = 'cards';

export interface Settings {
  readonly locale: Locale;
  readonly theme: ThemeSetting;
  readonly listMode: ListMode;
  /** D63: the user's own forks show their original's tags, in search and the filters too. */
  readonly forkTags: boolean;
  /** D64: how the pages look; a switch changes no data. On the device only, like the theme. */
  readonly look: Look;
}

export type SettingName = keyof Settings;
export type SettingsPatch = Partial<Settings>;

export const DEFAULT_SETTINGS: Settings = {
  locale: DEFAULT_LOCALE,
  theme: DEFAULT_THEME_SETTING,
  listMode: DEFAULT_LIST_MODE,
  forkTags: true,
  look: DEFAULT_LOOK,
};

const SETTING_NAMES: readonly SettingName[] = ['locale', 'theme', 'listMode', 'forkTags', 'look'];

const fieldSchemas = {
  locale: z.enum(LOCALES),
  theme: z.enum(THEME_SETTINGS),
  listMode: z.enum(LIST_MODES),
  forkTags: z.boolean(),
  look: z.enum(LOOKS),
} as const;

const patchSchema = z.strictObject({
  locale: fieldSchemas.locale.optional(),
  theme: fieldSchemas.theme.optional(),
  listMode: fieldSchemas.listMode.optional(),
  forkTags: fieldSchemas.forkTags.optional(),
  look: fieldSchemas.look.optional(),
});

export interface ParsedSettings {
  readonly settings: Settings;
  /** The fields whose stored value was invalid and fell back to the default. */
  readonly invalid: readonly SettingName[];
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readField<K extends SettingName>(
  record: Readonly<Record<string, unknown>>,
  name: K,
): { readonly value: Settings[K]; readonly invalid: boolean } {
  if (!Object.hasOwn(record, name)) {
    return { value: DEFAULT_SETTINGS[name], invalid: false };
  }
  const parsed = fieldSchemas[name].safeParse(record[name]);
  // Safe: each schema of fieldSchemas parses exactly the type of its setting.
  return parsed.success
    ? { value: parsed.data as Settings[K], invalid: false }
    : { value: DEFAULT_SETTINGS[name], invalid: true };
}

/** Reads a stored record: unknown keys are dropped, and each bad field gets its default. */
export function parseSettings(raw: unknown): ParsedSettings {
  if (raw === undefined) {
    return { settings: DEFAULT_SETTINGS, invalid: [] };
  }
  if (!isRecord(raw)) {
    return { settings: DEFAULT_SETTINGS, invalid: SETTING_NAMES };
  }
  const fields = {
    locale: readField(raw, 'locale'),
    theme: readField(raw, 'theme'),
    listMode: readField(raw, 'listMode'),
    forkTags: readField(raw, 'forkTags'),
    look: readField(raw, 'look'),
  };
  return {
    settings: {
      locale: fields.locale.value,
      theme: fields.theme.value,
      listMode: fields.listMode.value,
      forkTags: fields.forkTags.value,
      look: fields.look.value,
    },
    invalid: SETTING_NAMES.filter((name) => fields[name].invalid),
  };
}

/** Checks a change from the user interface: known fields with allowed values only. */
export function parseSettingsPatch(raw: unknown): Result<SettingsPatch, MessageKey> {
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return err('errors.settings.invalid');
  }
  const { locale, theme, listMode, forkTags, look } = parsed.data;
  return ok({
    ...(locale === undefined ? {} : { locale }),
    ...(theme === undefined ? {} : { theme }),
    ...(listMode === undefined ? {} : { listMode }),
    ...(forkTags === undefined ? {} : { forkTags }),
    ...(look === undefined ? {} : { look }),
  });
}
