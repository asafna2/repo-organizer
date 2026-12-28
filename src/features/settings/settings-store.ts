// T2.19 (PRD 3.4): reads, writes and watches `settings.v1` in storage.local. A stored value that
// fails validation falls back to its default and is logged for diagnostics by field name, never
// by value. A saved theme is mirrored to localStorage (no-flash start), and every extension page
// that watches the store applies a change at once, without a reload. Perf (2026-11-12): the
// language is mirrored too, whenever it is read, saved or seen, so a page can draw before it loads.
// D64: so is the look, so theme-boot.js writes data-look before the first paint. D8 (2026-12-28):
// a record without a valid language reads as the one the page showed last (its mirror), so the
// change of the default to English switches no install that never stored a language; the worker,
// which has no mirror, reads the default.
import { browser } from 'wxt/browser';
import type { MessageKey } from '@/shared/i18n/en';
import { isLocale, type Locale } from '@/shared/i18n/locale';
import { readLocaleMirror, writeLocaleMirror } from '@/shared/i18n/locale-mirror';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { writeLookMirror } from '@/shared/ui/look/look-mirror';
import { writeThemeMirror } from '@/shared/ui/theme/theme-mirror';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  parseSettings,
  parseSettingsPatch,
  type Settings,
  type SettingsPatch,
} from './settings-schema';

/** The part of `browser.storage.local` the store uses; tests may pass a failing one. */
export interface SettingsStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface SettingsStoreOptions {
  readonly storage?: SettingsStorage;
  readonly logger?: Logger;
}

export interface SettingsStore {
  /** The stored settings, with defaults for missing or invalid fields; never throws. */
  readonly load: () => Promise<Settings>;
  /**
   * Security review LOW-2 (D63): as `load`, but null when the storage cannot be read at all, for a
   * reader that must not take the defaults then; an unset or invalid field still reads as its own.
   */
  readonly tryLoad: () => Promise<Settings | null>;
  /** Validates and saves a change; resolves with the full settings that were written. */
  readonly save: (patch: SettingsPatch) => Promise<Result<Settings, MessageKey>>;
  /** Calls `onChange` whenever any page saves the settings; returns a function that stops. */
  readonly watch: (onChange: (settings: Settings) => void) => () => void;
  /**
   * D8 (2026-12-28): stores `locale` only when no valid language is stored yet, so an install
   * keeps its own language whatever the default becomes. Only the language is added: the other
   * fields keep following their defaults. Resolves true when it wrote; never throws.
   */
  readonly keepLocale: (locale: Locale) => Promise<boolean>;
}

type StorageChanges = Record<string, { newValue?: unknown }>;

function isRecord(raw: unknown): raw is Readonly<Record<string, unknown>> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function hasValidLocale(raw: unknown): boolean {
  return isRecord(raw) && isLocale(raw['locale']);
}

function read(raw: unknown, log: Logger): Settings {
  const { settings, invalid } = parseSettings(raw);
  invalid.forEach((field) => {
    log.warn('A stored setting was invalid and fell back to its default.', {
      key: SETTINGS_KEY,
      field,
    });
  });
  if (hasValidLocale(raw)) {
    return settings;
  }
  // D8: a page goes on in the language it showed last; a save then stores that one.
  return { ...settings, locale: readLocaleMirror() ?? settings.locale };
}

async function tryLoad(storage: SettingsStorage, log: Logger): Promise<Settings | null> {
  try {
    const settings = read((await storage.get(SETTINGS_KEY))[SETTINGS_KEY], log);
    // Perf (2026-11-12): the next page start knows the language before it reads the settings.
    writeLocaleMirror(settings.locale);
    writeLookMirror(settings.look);
    return settings;
  } catch {
    log.warn('The settings could not be read.', { key: SETTINGS_KEY });
    return null;
  }
}

async function load(storage: SettingsStorage, log: Logger): Promise<Settings> {
  const settings = await tryLoad(storage, log);
  if (settings === null) {
    log.warn('The defaults apply.', { key: SETTINGS_KEY });
    return DEFAULT_SETTINGS;
  }
  return settings;
}

async function save(
  storage: SettingsStorage,
  log: Logger,
  patch: SettingsPatch,
): Promise<Result<Settings, MessageKey>> {
  const change = parseSettingsPatch(patch);
  if (!change.success) {
    return change;
  }
  // Review K: a change merges into what is stored; when that cannot be read, nothing is written,
  // so the defaults never replace the stored theme, language, list mode, look or fork tags.
  const stored = await tryLoad(storage, log);
  if (stored === null) {
    return err('errors.settings.storage');
  }
  const next: Settings = { ...stored, ...change.data };
  try {
    await storage.set({ [SETTINGS_KEY]: next });
    // Only a saved theme is mirrored: a mirror of an unsaved one would paint the wrong theme at
    // every later page start (review L6). The watchers of other pages mirror it too.
    if (change.data.theme !== undefined) {
      writeThemeMirror(change.data.theme);
    }
    writeLocaleMirror(next.locale);
    writeLookMirror(next.look);
    return ok(next);
  } catch {
    log.warn('The settings could not be saved.', { key: SETTINGS_KEY });
    return err('errors.settings.storage');
  }
}

/** The stored record as it is, or null when the storage cannot be read. */
async function readRecord(storage: SettingsStorage): Promise<{ readonly raw: unknown } | null> {
  try {
    return { raw: (await storage.get(SETTINGS_KEY))[SETTINGS_KEY] };
  } catch {
    return null;
  }
}

async function keepLocale(storage: SettingsStorage, log: Logger, locale: Locale): Promise<boolean> {
  const stored = await readRecord(storage);
  if (stored === null) {
    log.warn('The settings could not be read.', { key: SETTINGS_KEY });
    return false;
  }
  if (hasValidLocale(stored.raw)) {
    return false;
  }
  // Written from the same read that found no language, with the language alone added: a full
  // record would fix every other field at today's default (code review, 2026-12-28).
  const record = isRecord(stored.raw) ? stored.raw : {};
  try {
    await storage.set({ [SETTINGS_KEY]: { ...record, locale } });
    writeLocaleMirror(locale);
    return true;
  } catch {
    log.warn('The settings could not be saved.', { key: SETTINGS_KEY });
    return false;
  }
}

function watch(log: Logger, onChange: (settings: Settings) => void): () => void {
  const listener = (changes: StorageChanges, area: string): void => {
    const change = changes[SETTINGS_KEY];
    if (area !== 'local' || change === undefined) {
      return;
    }
    const settings = read(change.newValue, log);
    writeThemeMirror(settings.theme);
    writeLocaleMirror(settings.locale);
    writeLookMirror(settings.look);
    onChange(settings);
  };
  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}

export function createSettingsStore(options: SettingsStoreOptions = {}): SettingsStore {
  const storage = options.storage ?? browser.storage.local;
  const log = options.logger ?? sharedLogger;
  return {
    load: () => load(storage, log),
    tryLoad: () => tryLoad(storage, log),
    save: (patch) => save(storage, log, patch),
    watch: (onChange) => watch(log, onChange),
    keepLocale: (locale) => keepLocale(storage, log, locale),
  };
}
