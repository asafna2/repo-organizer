import type { ResolvedTheme, ThemeSetting } from './theme';

/** True while the system prefers a dark color scheme; follows changes at runtime (D51). */
export function usePrefersDark(): boolean {
  throw new Error('not implemented');
}

/** Resolves the setting, writes data-theme on `root` and returns the resolved theme. */
export function useTheme(setting: ThemeSetting, root?: Element): ResolvedTheme {
  throw new Error(`not implemented: ${setting} ${root?.tagName ?? 'document'}`);
}
