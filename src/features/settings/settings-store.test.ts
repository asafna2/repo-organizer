// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { LOCALE_MIRROR_KEY } from '@/shared/i18n/locale-mirror';
import { createLogger } from '@/shared/logger';
import { LOOK_MIRROR_KEY } from '@/shared/ui/look/look-mirror';
import { THEME_MIRROR_KEY } from '@/shared/ui/theme/theme-mirror';
import { DEFAULT_SETTINGS, SETTINGS_KEY } from './settings-schema';
import { createSettingsStore } from './settings-store';

function testLogger() {
  return createLogger({ dev: false });
}

beforeEach(() => {
  localStorage.clear();
});

describe('createSettingsStore', () => {
  it('loads the defaults when nothing is stored', async () => {
    expect(await createSettingsStore().load()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves a change, keeps the other fields and reads it back', async () => {
    const store = createSettingsStore();

    const saved = await store.save({ listMode: 'compact' });

    expect(saved).toEqual({ success: true, data: { ...DEFAULT_SETTINGS, listMode: 'compact' } });
    expect(await store.load()).toEqual({ ...DEFAULT_SETTINGS, listMode: 'compact' });
    expect((await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]).toEqual({
      ...DEFAULT_SETTINGS,
      listMode: 'compact',
    });
  });

  it('falls back to the default for an invalid stored value and records it for diagnostics', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'neon', listMode: 'compact' } });
    const log = testLogger();

    const settings = await createSettingsStore({ logger: log }).load();

    expect(settings).toEqual({ ...DEFAULT_SETTINGS, listMode: 'compact' });
    expect(log.entries()).toEqual([
      expect.objectContaining({
        level: 'warn',
        context: { key: SETTINGS_KEY, field: 'theme' },
      }),
    ]);
    // The diagnostic names the field, never the stored value.
    expect(JSON.stringify(log.entries())).not.toContain('neon');
  });

  it('mirrors an explicit theme to localStorage once it is saved', async () => {
    const store = createSettingsStore();

    await store.save({ theme: 'dark' });

    expect(localStorage.getItem(THEME_MIRROR_KEY)).toBe('dark');
  });

  // Review L6: a mirror of an unsaved theme painted the wrong theme at every later page start.
  it('leaves the mirror alone when the write fails', async () => {
    localStorage.setItem(THEME_MIRROR_KEY, 'light');
    const store = createSettingsStore({
      storage: { get: () => Promise.resolve({}), set: () => Promise.reject(new Error('full')) },
    });

    await store.save({ theme: 'dark' });

    expect(localStorage.getItem(THEME_MIRROR_KEY)).toBe('light');
  });

  it('refuses an invalid change without writing anything', async () => {
    const store = createSettingsStore();

    // @ts-expect-error -- a value the type does not allow, as untrusted input could carry.
    expect(await store.save({ theme: 'neon' })).toEqual({
      success: false,
      error: 'errors.settings.invalid',
    });
    expect(await fakeBrowser.storage.local.get(SETTINGS_KEY)).toEqual({});
    expect(localStorage.getItem(THEME_MIRROR_KEY)).toBeNull();
  });

  it('reports a failed write with an i18n key', async () => {
    const storage = {
      get: () => Promise.resolve({}),
      set: () => Promise.reject(new Error('quota')),
    };

    expect(await createSettingsStore({ storage }).save({ listMode: 'compact' })).toEqual({
      success: false,
      error: 'errors.settings.storage',
    });
  });

  it('keeps the stored look and the other fields when a read fails during a change (review K)', async () => {
    const stored = {
      theme: 'dark',
      locale: 'en',
      listMode: 'compact',
      look: 'original',
      forkTags: false,
    };
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: stored });
    const local = fakeBrowser.storage.local;
    const get = vi.fn((keys: string) => local.get(keys)).mockRejectedValueOnce(new Error('busy'));
    const set = vi.fn((items: Record<string, unknown>) => local.set(items));
    const store = createSettingsStore({ storage: { get, set }, logger: testLogger() });

    expect(await store.save({ look: 'new' })).toEqual({
      success: false,
      error: 'errors.settings.storage',
    });
    expect(set).not.toHaveBeenCalled();
    expect((await local.get(SETTINGS_KEY))[SETTINGS_KEY]).toEqual(stored);
    expect(await store.save({ look: 'new' })).toEqual({
      success: true,
      data: { ...stored, look: 'new' },
    });
  });

  it('loads the defaults when storage cannot be read', async () => {
    const storage = {
      get: () => Promise.reject(new Error('gone')),
      set: () => Promise.resolve(),
    };

    expect(await createSettingsStore({ storage, logger: testLogger() }).load()).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('tells watchers about changes from any page, and stops when asked', async () => {
    const store = createSettingsStore();
    const seen = vi.fn();
    const stop = store.watch(seen);

    await createSettingsStore().save({ theme: 'light' });
    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, theme: 'light' });
    });
    expect(localStorage.getItem(THEME_MIRROR_KEY)).toBe('light');

    stop();
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark' } });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  // Perf (2026-11-12): pages read the language from the mirror before the settings load.
  it('mirrors the stored language when it loads, saves or sees a change', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'en' } });
    const store = createSettingsStore();

    await store.load();
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('en');

    await store.save({ locale: 'he' });
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('he');

    store.watch(vi.fn());
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'en' } });
    await vi.waitFor(() => {
      expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('en');
    });
  });

  it('leaves the language mirror alone when a write fails', async () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'he');
    const store = createSettingsStore({
      storage: { get: () => Promise.resolve({}), set: () => Promise.reject(new Error('full')) },
    });

    await store.save({ locale: 'en' });

    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('he');
  });

  // D64: theme-boot.js writes data-look from the mirror before the first paint.
  it('mirrors the stored look when it loads, saves or sees a change', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { look: 'original' } });
    const store = createSettingsStore();

    await store.load();
    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('original');

    await store.save({ look: 'new' });
    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('new');
    expect((await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]).toEqual(
      DEFAULT_SETTINGS,
    );

    store.watch(vi.fn());
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { look: 'original' } });
    await vi.waitFor(() => {
      expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('original');
    });
  });

  it('mirrors the new look for a record from before the setting', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark' } });

    expect((await createSettingsStore().load()).look).toBe('new');
    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('new');
  });

  it('leaves the look mirror alone when a read or a write fails', async () => {
    localStorage.setItem(LOOK_MIRROR_KEY, 'original');
    const unreadable = createSettingsStore({
      storage: { get: () => Promise.reject(new Error('gone')), set: () => Promise.resolve() },
      logger: testLogger(),
    });
    const full = createSettingsStore({
      storage: {
        get: () => Promise.resolve({ [SETTINGS_KEY]: { look: 'original' } }),
        set: () => Promise.reject(new Error('full')),
      },
    });

    await unreadable.load();
    await full.save({ look: 'new' });

    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('original');
  });

  it('ignores changes to other keys and other areas', async () => {
    const seen = vi.fn();
    createSettingsStore().watch(seen);

    await fakeBrowser.storage.local.set({ 'sync.progress': { phase: 'idle' } });
    await fakeBrowser.storage.sync.set({ [SETTINGS_KEY]: { theme: 'dark' } });

    expect(seen).not.toHaveBeenCalled();
  });
});

// Security review LOW-2 (D63): the worker turns the original's tags off when the settings cannot
// be read, so `tryLoad` says so instead of falling back to the defaults; an unset field still
// reads as its default.
describe('tryLoad', () => {
  it('gives null when the storage cannot be read', async () => {
    const store = createSettingsStore({
      storage: { get: () => Promise.reject(new Error('broken')), set: () => Promise.resolve() },
      logger: testLogger(),
    });

    expect(await store.tryLoad()).toBeNull();
    expect(await store.load()).toEqual(DEFAULT_SETTINGS);
  });

  it('gives the stored settings, with the default for a field left out', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark' } });

    expect(await createSettingsStore().tryLoad()).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'dark',
      forkTags: true,
    });
  });
});

// D8 (2026-12-28): English became the default. A record without a valid language reads as the
// one the page showed last, and `keepLocale` stores a language only where none is.
describe('the language without a stored one (D8)', () => {
  it('reads the mirrored language, and saves it with a change', async () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'he');
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark' } });
    const store = createSettingsStore();

    expect((await store.load()).locale).toBe('he');
    await store.save({ look: 'original' });

    expect((await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]).toMatchObject({
      locale: 'he',
      theme: 'dark',
      look: 'original',
    });
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('he');
  });

  it('prefers a stored language to the mirror', async () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'he');
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'en' } });

    expect((await createSettingsStore().load()).locale).toBe('en');
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('en');
  });

  it('reads the default, English, without a stored or a mirrored language', async () => {
    expect((await createSettingsStore().load()).locale).toBe('en');
  });
});

describe('keepLocale', () => {
  async function stored(): Promise<unknown> {
    return (await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY];
  }

  it('adds the language alone where none is stored, and says so', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark' } });

    expect(await createSettingsStore().keepLocale('he')).toBe(true);
    expect(await stored()).toEqual({ theme: 'dark', locale: 'he' });
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('he');
  });

  it('keeps a stored language, and says it wrote nothing', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'en' } });

    expect(await createSettingsStore().keepLocale('he')).toBe(false);
    expect(await stored()).toEqual({ locale: 'en' });
  });

  it('replaces a record that is not an object', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: ['he'] });

    expect(await createSettingsStore().keepLocale('en')).toBe(true);
    expect(await stored()).toEqual({ locale: 'en' });
  });

  it('writes nothing when the storage cannot be read, and resolves false when a write fails', async () => {
    const set = vi.fn(() => Promise.resolve());
    const unreadable = createSettingsStore({
      storage: { get: () => Promise.reject(new Error('broken')), set },
      logger: testLogger(),
    });
    const full = createSettingsStore({
      storage: { get: () => Promise.resolve({}), set: () => Promise.reject(new Error('full')) },
      logger: testLogger(),
    });

    expect(await unreadable.keepLocale('en')).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(await full.keepLocale('en')).toBe(false);
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBeNull();
  });
});
