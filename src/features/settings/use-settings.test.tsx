import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { LOCALE_MIRROR_KEY } from '@/shared/i18n/locale-mirror';
import { createLogger } from '@/shared/logger';
import { LOOK_MIRROR_KEY } from '@/shared/ui/look/look-mirror';
import { THEME_MIRROR_KEY } from '@/shared/ui/theme/theme-mirror';
import { DEFAULT_SETTINGS, SETTINGS_KEY } from './settings-schema';
import { createSettingsStore } from './settings-store';
import { useSettings } from './use-settings';

beforeEach(() => {
  localStorage.clear();
});

describe('useSettings', () => {
  it('starts from the mirrored theme, then reads the stored settings', async () => {
    localStorage.setItem(THEME_MIRROR_KEY, 'dark');
    await fakeBrowser.storage.local.set({
      [SETTINGS_KEY]: { locale: 'en', theme: 'dark', listMode: 'compact' },
    });

    const { result } = renderHook(() => useSettings());

    expect(result.current.ready).toBe(false);
    expect(result.current.settings.theme).toBe('dark');
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });
    // D63: a record from before the fork tags setting reads it as on; D64: and the new look.
    expect(result.current.settings).toEqual({
      locale: 'en',
      theme: 'dark',
      listMode: 'compact',
      forkTags: true,
      look: 'new',
    });
  });

  it('applies a change at once and keeps it in storage', async () => {
    const { result } = renderHook(() => useSettings());
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    act(() => {
      result.current.update({ listMode: 'compact' });
    });

    expect(result.current.settings.listMode).toBe('compact');
    await waitFor(async () => {
      expect(await createSettingsStore().load()).toEqual({
        ...DEFAULT_SETTINGS,
        listMode: 'compact',
      });
    });
  });

  it('follows a change saved by another page', async () => {
    const { result } = renderHook(() => useSettings());
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    await act(async () => {
      await createSettingsStore().save({ theme: 'light' });
    });

    await waitFor(() => {
      expect(result.current.settings.theme).toBe('light');
    });
  });

  // D63: an open dashboard follows the fork tags switch of the settings page at once.
  it('follows the fork tags switch saved by another page', async () => {
    const { result } = renderHook(() => useSettings());
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });
    expect(result.current.settings.forkTags).toBe(true);

    await act(async () => {
      await createSettingsStore().save({ forkTags: false });
    });

    await waitFor(() => {
      expect(result.current.settings.forkTags).toBe(false);
    });
  });

  // Review L4: the first read must not overwrite a newer change that arrived before it.
  it('keeps a change saved by another page before the first read finished', async () => {
    let finishRead: (value: Record<string, unknown>) => void = () => undefined;
    const firstRead = new Promise<Record<string, unknown>>((resolve) => {
      finishRead = resolve;
    });
    const store = createSettingsStore({
      storage: { get: () => firstRead, set: () => Promise.resolve() },
    });
    const { result } = renderHook(() => useSettings(store));

    await act(async () => {
      await fakeBrowser.storage.local.set({
        [SETTINGS_KEY]: { ...DEFAULT_SETTINGS, theme: 'dark' },
      });
    });
    await act(async () => {
      finishRead({ [SETTINGS_KEY]: { ...DEFAULT_SETTINGS, theme: 'light' } });
      await firstRead;
    });

    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });
    expect(result.current.settings.theme).toBe('dark');
  });

  it('shows an error and returns to the stored settings when a save fails', async () => {
    const store = createSettingsStore({
      storage: { get: () => Promise.resolve({}), set: () => Promise.reject(new Error('full')) },
    });
    const { result } = renderHook(() => useSettings(store));
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    act(() => {
      result.current.update({ listMode: 'compact' });
    });

    await waitFor(() => {
      expect(result.current.error).toBe('errors.settings.storage');
    });
    expect(result.current.settings.listMode).toBe('cards');
  });

  // Perf (2026-11-12): with the language mirrored, a page may draw before the settings load.
  it('starts from the mirrored language, and is primed before the stored settings come', () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'en');
    const store = createSettingsStore({
      storage: { get: () => new Promise<never>(() => undefined), set: () => Promise.resolve() },
    });

    const { result } = renderHook(() => useSettings(store));

    expect(result.current.ready).toBe(false);
    expect(result.current.primed).toBe(true);
    expect(result.current.settings.locale).toBe('en');
  });

  it('is primed only once the stored settings come when no language is mirrored', async () => {
    const { result } = renderHook(() => useSettings());

    expect(result.current.primed).toBe(false);
    await waitFor(() => {
      expect(result.current.primed).toBe(true);
    });
    expect(result.current.ready).toBe(true);
  });

  // Code review P-L8: a stale mirror (the language was changed where no page saw it) gives way to
  // the stored settings, and is written again; a mirror that is not a language is not used.
  it('corrects a stale mirrored language from the stored settings, and mirrors it again', async () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'en');
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'he' } });

    const { result } = renderHook(() => useSettings());

    expect(result.current.settings.locale).toBe('en');
    expect(result.current.primed).toBe(true);
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });
    expect(result.current.settings.locale).toBe('he');
    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('he');
  });

  // D64: the first render already has the mirrored look, as data-look has it since theme-boot.js.
  it('starts from the mirrored look, then reads the stored one', async () => {
    localStorage.setItem(LOOK_MIRROR_KEY, 'original');
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { look: 'new' } });

    const { result } = renderHook(() => useSettings());

    expect(result.current.settings.look).toBe('original');
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });
    expect(result.current.settings.look).toBe('new');
    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('new');
  });

  it('keeps the mirrored look and theme when the stored settings cannot be read (review K)', async () => {
    localStorage.setItem(LOOK_MIRROR_KEY, 'original');
    localStorage.setItem(THEME_MIRROR_KEY, 'dark');
    const store = createSettingsStore({
      storage: { get: () => Promise.reject(new Error('busy')), set: () => Promise.resolve() },
      logger: createLogger({ dev: false }),
    });

    const { result } = renderHook(() => useSettings(store));
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    expect(result.current.settings).toMatchObject({ look: 'original', theme: 'dark' });
  });

  it('goes back to the settings it read when a change fails and so does the next read', async () => {
    const stored = { theme: 'dark', listMode: 'compact', look: 'original' };
    const get = vi
      .fn<(keys: string) => Promise<Record<string, unknown>>>(() =>
        Promise.reject(new Error('busy')),
      )
      .mockResolvedValueOnce({ [SETTINGS_KEY]: stored });
    const set = vi.fn(() => Promise.resolve());
    const store = createSettingsStore({
      storage: { get, set },
      logger: createLogger({ dev: false }),
    });
    const { result } = renderHook(() => useSettings(store));
    await waitFor(() => {
      expect(result.current.settings.look).toBe('original');
    });

    act(() => {
      result.current.update({ look: 'new' });
    });

    await waitFor(() => {
      expect(result.current.error).toBe('errors.settings.storage');
    });
    await waitFor(() => {
      expect(result.current.settings).toMatchObject(stored);
    });
    expect(set).not.toHaveBeenCalled();
  });

  it('starts from the new look when no look is mirrored, or a bad one', () => {
    localStorage.setItem(LOOK_MIRROR_KEY, 'retro');
    const store = createSettingsStore({
      storage: { get: () => new Promise<never>(() => undefined), set: () => Promise.resolve() },
    });

    const { result } = renderHook(() => useSettings(store));

    expect(result.current.settings.look).toBe('new');
  });

  // D64: a switch of the look is a settings change like any other, so it never touches data.
  it('switches the look at once and keeps the choice in storage', async () => {
    const { result } = renderHook(() => useSettings());
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    act(() => {
      result.current.update({ look: 'original' });
    });

    expect(result.current.settings.look).toBe('original');
    await waitFor(async () => {
      expect(await createSettingsStore().load()).toEqual({ ...DEFAULT_SETTINGS, look: 'original' });
    });
    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('original');
  });

  it.each(['fr', '__proto__', '<b>en</b>', ''])(
    'does not use a mirror of %j, and waits for the stored settings',
    async (value) => {
      localStorage.setItem(LOCALE_MIRROR_KEY, value);
      await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'en' } });

      const { result } = renderHook(() => useSettings());

      expect(result.current.primed).toBe(false);
      expect(result.current.settings.locale).toBe(DEFAULT_SETTINGS.locale);
      await waitFor(() => {
        expect(result.current.primed).toBe(true);
      });
      expect(result.current.settings.locale).toBe('en');
    },
  );
});
