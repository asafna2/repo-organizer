import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { SETTINGS_KEY } from '../../src/features/settings/settings-schema';
import { direction } from '../../src/shared/i18n/direction';
import type { Locale } from '../../src/shared/i18n/locale';
import { I18nProvider } from '../../src/shared/i18n/use-t';
import { LOOK_MIRROR_KEY } from '../../src/shared/ui/look/look-mirror';

// Shared helpers for component tests (jsdom).

/**
 * D64 (N12): a test of the whole dashboard keeps testing the original look, the one it was
 * written for: the stored setting and its mirror both say so. Call it after the test cleared the
 * storage; a new-look test does not call it, and gets the default, the new look.
 */
export async function fixOriginalLook(): Promise<void> {
  localStorage.setItem(LOOK_MIRROR_KEY, 'original');
  await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { look: 'original' } });
}

/**
 * Renders `ui` inside the i18n provider, with the document in that language's direction.
 * `rerender` keeps the provider.
 */
export function renderIn(locale: Locale, ui: ReactElement): RenderResult {
  document.documentElement.setAttribute('lang', locale);
  document.documentElement.setAttribute('dir', direction(locale));
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <I18nProvider locale={locale}>{children}</I18nProvider>
  );
  return render(ui, { wrapper: Wrapper });
}

/** Text without the bidi isolates (U+2068, U+2069) that t() puts around string parameters. */
export function plain(text: string | null | undefined): string {
  return (text ?? '').replace(/[⁨⁩]/g, '');
}

/** Makes every element report `width` pixels, as a laid-out page would (jsdom has no layout). */
export function stubElementWidth(width: number): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width,
    height: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

/** Scrolls the jsdom window to `y` and tells the listeners. */
export function scrollWindowTo(y: number): void {
  // eslint-disable-next-line functional/immutable-data -- jsdom has no layout, so no real scrolling.
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
}
