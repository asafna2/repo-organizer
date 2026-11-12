// Perf (2026-11-12, the user's report of a slow popup): the interface language, mirrored to
// localStorage as the theme is (shared/ui/theme/theme-mirror.ts), so a page knows it before the
// stored settings load: the popup draws its frame at once, and theme-boot.js (an external script
// in <head>, since MV3 forbids inline scripts) sets `lang` and `dir` before the first paint. The
// settings store writes it whenever it reads, saves or sees the stored language. Storage access can
// throw (blocked site data), so every access is guarded; without a mirror a page waits as before.
import { direction } from './direction';
import { isLocale, type Locale } from './locale';

export const LOCALE_MIRROR_KEY = 'ro.locale';

/** The part of `localStorage` the mirror uses. */
export interface MirrorStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

function pageStorage(): MirrorStorage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function writeLocaleMirror(
  locale: Locale,
  storage: MirrorStorage | null = pageStorage(),
): void {
  try {
    storage?.setItem(LOCALE_MIRROR_KEY, locale);
  } catch {
    // Blocked storage only costs the early start; the stored setting still applies.
  }
}

/** The mirrored language, or null when none is stored, readable or valid. */
export function readLocaleMirror(storage: MirrorStorage | null = pageStorage()): Locale | null {
  try {
    const value = storage?.getItem(LOCALE_MIRROR_KEY) ?? null;
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

/** Writes `lang` and `dir` from the mirrored language; leaves the HTML's own without a mirror. */
export function bootLocale(root: Element, storage: MirrorStorage | null = pageStorage()): void {
  const locale = readLocaleMirror(storage);
  if (locale !== null) {
    root.setAttribute('lang', locale);
    root.setAttribute('dir', direction(locale));
  }
}
