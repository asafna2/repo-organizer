// D51: the theme setting is light, dark or system; system follows prefers-color-scheme.
// The resolved theme is written as data-theme on the root element, and theme.css switches the
// Catalog tokens on that attribute.

export const THEME_SETTINGS = ['light', 'dark', 'system'] as const;

export type ThemeSetting = (typeof THEME_SETTINGS)[number];

export type ResolvedTheme = Exclude<ThemeSetting, 'system'>;

export const DEFAULT_THEME_SETTING: ThemeSetting = 'system';

export const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)';

export const THEME_ATTRIBUTE = 'data-theme';

export function isThemeSetting(value: unknown): value is ThemeSetting {
  throw new Error(`not implemented: ${String(value)}`);
}

export function resolveTheme(setting: ThemeSetting, prefersDark: boolean): ResolvedTheme {
  throw new Error(`not implemented: ${setting} ${String(prefersDark)}`);
}

export function applyTheme(theme: ResolvedTheme, root: Element): void {
  throw new Error(`not implemented: ${theme} ${root.tagName}`);
}
