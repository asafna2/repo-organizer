// Final code audit LOW-3 (D63): the popup draws as soon as the language mirror exists, before the
// stored settings arrive. Until they do, it reads the page with the original's tags off, so a user
// who turned them off never sees them, even for a moment, and the page is not read twice.
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { LOCALE_MIRROR_KEY } from '@/shared/i18n/locale-mirror';
import { ok } from '@/shared/result';
import { PopupApp } from './PopupApp';

const seen = vi.hoisted(() => vi.fn<(forkTags: boolean | undefined) => void>());

vi.mock('./CaptureScreen', () => ({
  CaptureScreen: (props: { readonly forkTags?: boolean }) => {
    seen(props.forkTags);
    return null;
  },
}));

beforeEach(() => {
  fakeBrowser.reset();
  localStorage.clear();
  localStorage.setItem(LOCALE_MIRROR_KEY, 'en');
  seen.mockClear();
});

/** The value of `forkTags` at each draw of the capture screen. */
function drawn(): readonly (boolean | undefined)[] {
  return seen.mock.calls.map(([forkTags]) => forkTags);
}

function renderPopup(): void {
  render(
    <PopupApp
      readTab={() =>
        Promise.resolve(
          ok({ url: 'https://example.com/', title: '', source: 'tab', stripped: false }),
        )
      }
      openDashboard={() => Promise.resolve()}
      close={vi.fn()}
    />,
  );
}

describe('PopupApp and the setting of the original tags', () => {
  it('never reads with them on while the stored setting, off, is on its way', async () => {
    await fakeBrowser.storage.local.set({ 'settings.v1': { locale: 'en', forkTags: false } });
    renderPopup();

    expect(drawn()[0]).toBe(false);
    await waitFor(() => {
      expect(drawn().length).toBeGreaterThan(1);
    });
    expect(drawn().every((value) => value === false)).toBe(true);
  });

  it('turns them on once the stored setting says so', async () => {
    await fakeBrowser.storage.local.set({ 'settings.v1': { locale: 'en', forkTags: true } });
    renderPopup();

    expect(drawn()[0]).toBe(false);
    await waitFor(() => {
      expect(drawn().at(-1)).toBe(true);
    });
  });
});
