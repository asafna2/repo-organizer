// D8 (2026-12-28, the maintainer's request): a new install starts in English. Each install keeps
// a language of its own from its first event on, so a later change of the default never switches
// anyone's interface: an install stores English, and an install from before the English default
// stores Hebrew, the default it had, at its first update (a reload of an unpacked build counts).
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fakeMenus, listening } from '../../../tests/support/menus';
import { savedLocale } from '@/features/follow-ups/reminder-locale';
import { listenForSaveLinkMenu } from '@/features/links/context-menu';
import { he } from '@/shared/i18n/he';
import { logger } from '@/shared/logger';
import { listenForInstallLocale, localeForInstall } from './install-locale';
import { SETTINGS_KEY } from './settings-schema';

async function stored(): Promise<unknown> {
  return (await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY];
}

type Details = Parameters<typeof fakeBrowser.runtime.onInstalled.trigger>[0];

/** Fires `details` and reads the record once the write the event started has settled. */
async function storedAfter(...events: readonly Details[]): Promise<unknown> {
  const installLocale = listenForInstallLocale();
  for (const details of events) {
    await fakeBrowser.runtime.onInstalled.trigger(details);
    await installLocale.after(() => Promise.resolve())();
  }
  return stored();
}

describe('localeForInstall', () => {
  it('gives English to a new install and Hebrew to an update, and nothing to other events', () => {
    expect(localeForInstall('install')).toBe('en');
    expect(localeForInstall('update')).toBe('he');
    expect(localeForInstall('chrome_update')).toBeNull();
    expect(localeForInstall('browser_update')).toBeNull();
    expect(localeForInstall('shared_module_update')).toBeNull();
  });
});

describe('listenForInstallLocale', () => {
  it('stores English, and only the language, for a new install', async () => {
    expect(await storedAfter({ reason: 'install' })).toEqual({ locale: 'en' });
  });

  it('keeps Hebrew for an install from before the English default, at its first update', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark', look: 'original' } });

    // The other fields stay as stored: none of them is fixed at today's default.
    expect(await storedAfter({ reason: 'update', previousVersion: '0.1.0' })).toEqual({
      theme: 'dark',
      look: 'original',
      locale: 'he',
    });
  });

  it('keeps Hebrew for an earlier install that never saved a setting', async () => {
    expect(await storedAfter({ reason: 'update', previousVersion: '0.1.0' })).toEqual({
      locale: 'he',
    });
  });

  it('never switches a new install to Hebrew at a later update', async () => {
    expect(
      await storedAfter(
        { reason: 'install' },
        { reason: 'update', previousVersion: '0.1.0' },
        { reason: 'update', previousVersion: '0.1.0' },
      ),
    ).toEqual({ locale: 'en' });
  });

  it('leaves a language the user chose as it is', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'en', theme: 'light' } });

    expect(await storedAfter({ reason: 'update', previousVersion: '0.1.0' })).toEqual({
      locale: 'en',
      theme: 'light',
    });
  });

  it('replaces a stored language that is not valid, keeping the rest', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { locale: 'fr', theme: 'light' } });

    expect(await storedAfter({ reason: 'update', previousVersion: '0.1.0' })).toEqual({
      locale: 'he',
      theme: 'light',
    });
  });

  it('writes nothing when the browser itself updates', async () => {
    // Firefox's browser_update is a reason of the same kind (localeForInstall above).
    expect(await storedAfter({ reason: 'chrome_update' })).toBeUndefined();
  });

  it('lets a reader of the same event read after the write', async () => {
    const installLocale = listenForInstallLocale();
    const read = installLocale.after(stored);

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });

    expect(await read()).toEqual({ locale: 'en' });
  });

  it('reads at once without an install event, and after a write that failed', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const installLocale = listenForInstallLocale({
      keepLocale: () => Promise.reject(new Error('full')),
    });
    const read = installLocale.after(() => Promise.resolve('read'));

    expect(await read()).toBe('read');
    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    expect(await read()).toBe('read');
    expect(warn).toHaveBeenCalledWith('The language of the install could not be kept.');
  });
});

// The wiring of background.ts: the menu is titled at the same onInstalled event, and reads the
// language only once the update has kept Hebrew (code review, 2026-12-28).
describe('the context menu at an update', () => {
  it('is titled in Hebrew for an earlier install that stored no language', async () => {
    const { menus } = listening(fakeMenus().menus);
    const installLocale = listenForInstallLocale();
    listenForSaveLinkMenu({
      menus,
      locale: installLocale.after(savedLocale()),
      openDashboard: vi.fn(),
      lastError: () => undefined,
    });

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'update', previousVersion: '0.1.0' });

    await vi.waitFor(() => {
      expect(menus.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: he['contextMenu.saveLink'] }),
        expect.any(Function),
      );
    });
  });
});
