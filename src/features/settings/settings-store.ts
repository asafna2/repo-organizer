// T2.19 (PRD 3.4): reads, writes and watches `settings.v1` in storage.local. A stored value that
// fails validation falls back to its default and is logged for diagnostics by field name, never
// by value. A saved theme is mirrored to localStorage (no-flash start), and every extension page
// that watches the store applies a change at once, without a reload. Perf (2026-11-12): the
// language is mirrored too, whenever it is read, saved or seen, so a page can draw before it loads.
// D64: so is the look, so theme-boot.js writes data-look before the first paint.
import { browser } from 'wxt/browser';
import type { MessageKey } from '@/shared/i18n/en';
import { writeLocaleMirror } from '@/shared/i18n/locale-mirror';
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
}

type StorageChanges = Record<string, { newValue?: unknown }>;

function read(raw: unknown, log: Logger): Settings {
  const { settings, invalid } = parseSettings(raw);
  invalid.forEach((field) => {
    log.warn('A stored setting was invalid and fell back to its default.', {
      key: SETTINGS_KEY,
      field,
    });
  });
  return settings;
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
  };
}
