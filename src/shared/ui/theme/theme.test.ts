import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THEME_SETTING,
  isThemeSetting,
  PREFERS_DARK_QUERY,
  resolveTheme,
  THEME_SETTINGS,
} from './theme';

describe('resolveTheme', () => {
  it.each([
    ['light', false, 'light'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['dark', true, 'dark'],
    ['system', false, 'light'],
    ['system', true, 'dark'],
  ] as const)('resolves %s with prefersDark=%s to %s', (setting, prefersDark, expected) => {
    expect(resolveTheme(setting, prefersDark)).toBe(expected);
  });
});

describe('theme settings', () => {
  it('offers light, dark and system, and follows the system by default (D51)', () => {
    expect(THEME_SETTINGS).toEqual(['light', 'dark', 'system']);
    expect(DEFAULT_THEME_SETTING).toBe('system');
  });

  it('watches the dark color scheme media query', () => {
    expect(PREFERS_DARK_QUERY).toBe('(prefers-color-scheme: dark)');
  });

  it.each(['light', 'dark', 'system'])('accepts %s', (value) => {
    expect(isThemeSetting(value)).toBe(true);
  });

  it.each(['auto', 'Dark', '', 1, null, undefined, {}])('rejects %s', (value) => {
    expect(isThemeSetting(value)).toBe(false);
  });
});
