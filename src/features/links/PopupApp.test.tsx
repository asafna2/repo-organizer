import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { SETTINGS_KEY } from '@/features/settings/settings-schema';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { LOCALE_MIRROR_KEY } from '@/shared/i18n/locale-mirror';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { err, ok } from '@/shared/result';
import { PopupApp } from './PopupApp';
import { storeHebrew } from '../../../tests/support/settings';

// T7.17, D12, D51: the popup is the extension icon's small window: the brand, "Open dashboard"
// and the capture form, in the language and theme of the settings, 400px wide.

const TAB: CapturedTab = {
  url: 'https://example.com/page',
  title: 'Page',
  source: 'tab',
  stripped: false,
};

beforeEach(async () => {
  fakeBrowser.reset();
  localStorage.clear();
  await storeHebrew();
  await getDb().repos.clear();
  await createRepoStore(getDb()).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
  document.documentElement.removeAttribute('data-theme');
  // popup.html has a <title> (WXT's action tooltip); the jsdom document gets one too.
  document.head.replaceChildren(document.createElement('title'));
});

function renderPopup() {
  const openDashboard = vi.fn(() => Promise.resolve());
  const close = vi.fn();
  render(
    <PopupApp
      readTab={() => Promise.resolve(ok(TAB))}
      openDashboard={openDashboard}
      close={close}
    />,
  );
  return { openDashboard, close };
}

describe('PopupApp', () => {
  it('shows the brand and the capture with the saved theme, and opens the dashboard', async () => {
    await fakeBrowser.storage.local.set({ 'settings.v1': { locale: 'en', theme: 'dark' } });
    const { openDashboard, close } = renderPopup();

    expect(await screen.findByText(TAB.url)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: en['capture.dialog'] })).toBeTruthy();
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    // The page's <title> is the action's localized tooltip placeholder (WXT); the page names itself.
    expect(document.title).toBe(en['capture.dialog']);
    fireEvent.click(screen.getByRole('button', { name: en['capture.openDashboard'] }));
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(openDashboard).toHaveBeenCalledWith(undefined);
  });

  // Perf (2026-11-12, the user's report of a slow popup): with the language mirrored, the frame
  // and a quiet "Reading the tab…" show at once, before the stored settings or the tab come.
  it('draws its frame at once in the mirrored language, before the settings are read', () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'en');
    const never = new Promise<Record<string, unknown>>(() => undefined);
    vi.spyOn(fakeBrowser.storage.local, 'get').mockReturnValue(never as never);
    render(
      <PopupApp
        readTab={() => new Promise<never>(() => undefined)}
        openDashboard={vi.fn(() => Promise.resolve())}
        close={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: en['capture.dialog'] });
    expect(dialog.textContent).toContain(en['capture.loading']);
    expect(screen.getByRole('button', { name: en['capture.openDashboard'] })).toBeTruthy();
  });

  // Code review P-L1: on a first open without a mirrored language, a text-free frame stays until
  // the settings come, never an empty popup (React empties #root on its first render).
  it('keeps a text-free frame on a first open while the settings are read', () => {
    const never = new Promise<Record<string, unknown>>(() => undefined);
    vi.spyOn(fakeBrowser.storage.local, 'get').mockReturnValue(never as never);
    const { container } = render(
      <PopupApp
        readTab={() => new Promise<never>(() => undefined)}
        openDashboard={vi.fn(() => Promise.resolve())}
        close={vi.fn()}
      />,
    );

    const frame = container.firstElementChild;
    expect(frame?.getAttribute('aria-hidden')).toBe('true');
    expect(frame?.className).toContain('w-[400px]');
    expect(frame?.textContent).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('speaks English when nothing is stored (D8)', async () => {
    await fakeBrowser.storage.local.remove(SETTINGS_KEY);
    renderPopup();

    expect(await screen.findByRole('dialog', { name: en['capture.dialog'] })).toBeTruthy();
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');
  });

  it('speaks Hebrew once it is the stored language', async () => {
    renderPopup();

    expect(await screen.findByRole('dialog', { name: he['capture.dialog'] })).toBeTruthy();
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
  });

  // Try-out 2026-11-12: Chrome cuts a popup at 600px, so a long list of destinations pushed "Save
  // link" out of reach. The frame stops at 600px, its middle scrolls, and the footer with the
  // save button stays below the scrolling part, always in view.
  it('keeps the save button pinned below the scrolling part of a frame capped at 600px', async () => {
    renderPopup();

    const save = await screen.findByRole('button', { name: he['capture.save'] });
    const dialog = screen.getByRole('dialog', { name: he['capture.dialog'] });
    expect(dialog.className).toContain('max-h-[600px]');
    const scroller = dialog.querySelector('.overflow-y-auto');
    expect(scroller).not.toBeNull();
    expect(scroller?.contains(save)).toBe(false);
    expect(scroller?.contains(screen.getByText(TAB.url))).toBe(true);
    expect(dialog.contains(save)).toBe(true);
  });

  // Try-out 2026-11-08: on a page whose URL the browser hides (chrome://extensions) the popup
  // says without alarm that the page cannot be saved, and opening the dashboard is its action:
  // the one "Open dashboard" of the popup's head (round 1 report: no second one below it).
  it('opens the dashboard from a page that cannot be saved, without an error', async () => {
    const openDashboard = vi.fn(() => Promise.resolve());
    const close = vi.fn();
    render(
      <PopupApp
        readTab={() => Promise.resolve(err('errors.capture.noTab'))}
        openDashboard={openDashboard}
        close={close}
      />,
    );

    expect(await screen.findByText('את הדף הזה אי אפשר לשמור')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    const buttons = screen.getAllByRole('button', { name: he['capture.openDashboard'] });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0] ?? document.body);
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(openDashboard).toHaveBeenCalledWith(undefined);
  });
});
