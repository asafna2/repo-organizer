// T2.19, no flash of the wrong theme: an explicitly saved theme setting is mirrored synchronously
// to localStorage, and src/entrypoints/theme-boot.ts (an external script in <head>, since MV3
// forbids inline scripts) calls bootTheme before the first paint. Without a mirror, data-theme
// stays unset and theme.css follows the system, which is what the default setting resolves to.
// Storage access can throw (blocked site data), so every access is guarded.
import { applyTheme, isThemeSetting, PREFERS_DARK_QUERY, resolveTheme } from './theme';
import type { ThemeSetting } from './theme';

export const THEME_MIRROR_KEY = 'ro.theme';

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

function systemPrefersDark(): boolean {
  const host = globalThis as Partial<Pick<typeof globalThis, 'matchMedia'>>;
  return host.matchMedia?.(PREFERS_DARK_QUERY).matches ?? false;
}

export function writeThemeMirror(
  setting: ThemeSetting,
  storage: MirrorStorage | null = pageStorage(),
): void {
  try {
    storage?.setItem(THEME_MIRROR_KEY, setting);
  } catch {
    // Blocked storage only costs the no-flash start; the stored setting still applies.
  }
}

/** The mirrored setting, or null when none is stored, readable or valid. */
export function readThemeMirror(
  storage: MirrorStorage | null = pageStorage(),
): ThemeSetting | null {
  try {
    const value = storage?.getItem(THEME_MIRROR_KEY) ?? null;
    return isThemeSetting(value) ? value : null;
  } catch {
    return null;
  }
}

/** Writes data-theme from the mirrored setting; leaves it unset when nothing is mirrored. */
export function bootTheme(
  root: Element,
  storage: MirrorStorage | null = pageStorage(),
  prefersDark: () => boolean = systemPrefersDark,
): void {
  const setting = readThemeMirror(storage);
  if (setting !== null) {
    applyTheme(resolveTheme(setting, prefersDark()), root);
  }
}
