import { useLayoutEffect, useSyncExternalStore } from 'react';
import {
  applyTheme,
  PREFERS_DARK_QUERY,
  resolveTheme,
  type ResolvedTheme,
  type ThemeSetting,
} from './theme';

// Hosts without matchMedia (jsdom in tests) count as a light system.
function prefersDarkQuery(): MediaQueryList | undefined {
  const host = globalThis as Partial<Pick<typeof globalThis, 'matchMedia'>>;
  return host.matchMedia?.(PREFERS_DARK_QUERY);
}

function subscribe(onChange: () => void): () => void {
  const query = prefersDarkQuery();
  query?.addEventListener('change', onChange);
  return () => {
    query?.removeEventListener('change', onChange);
  };
}

function readPrefersDark(): boolean {
  return prefersDarkQuery()?.matches ?? false;
}

function readServerPrefersDark(): boolean {
  return false;
}

/** True while the system prefers a dark color scheme; follows changes at runtime (D51). */
export function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribe, readPrefersDark, readServerPrefersDark);
}

/**
 * Resolves the setting, writes data-theme on `root` (the document element by default) and
 * returns the resolved theme. With "system" it follows prefers-color-scheme as it changes.
 */
export function useTheme(
  setting: ThemeSetting,
  root: Element = document.documentElement,
): ResolvedTheme {
  const theme = resolveTheme(setting, usePrefersDark());
  // A layout effect writes the attribute before the browser paints the new tree.
  useLayoutEffect(() => {
    applyTheme(theme, root);
  }, [theme, root]);
  return theme;
}
