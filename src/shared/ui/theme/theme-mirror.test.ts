// @vitest-environment jsdom
// T2.19, no-flash theme: the saved theme setting is mirrored to localStorage synchronously, and a
// small external script in <head> (MV3 forbids inline scripts) writes data-theme before paint.
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_MIRROR_KEY, bootTheme, readThemeMirror, writeThemeMirror } from './theme-mirror';

function memoryStorage(initial: Readonly<Record<string, string>> = {}) {
  let items: Readonly<Record<string, string>> = initial;
  return {
    getItem: (key: string) => (Object.hasOwn(items, key) ? (items[key] ?? null) : null),
    setItem: (key: string, value: string) => {
      items = { ...items, [key]: value };
    },
  };
}

function throwingStorage() {
  return {
    getItem: (): string | null => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
}

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  localStorage.clear();
});

describe('the theme mirror', () => {
  it('writes and reads the setting under one localStorage key', () => {
    const storage = memoryStorage();

    writeThemeMirror('dark', storage);

    expect(storage.getItem(THEME_MIRROR_KEY)).toBe('dark');
    expect(readThemeMirror(storage)).toBe('dark');
  });

  it('uses the page localStorage by default', () => {
    writeThemeMirror('light');

    expect(localStorage.getItem(THEME_MIRROR_KEY)).toBe('light');
    expect(readThemeMirror()).toBe('light');
  });

  it('reads nothing, or a value that is not a theme setting, as no mirror', () => {
    expect(readThemeMirror(memoryStorage())).toBeNull();
    expect(readThemeMirror(memoryStorage({ [THEME_MIRROR_KEY]: 'neon' }))).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    expect(() => {
      writeThemeMirror('dark', throwingStorage());
    }).not.toThrow();
    expect(readThemeMirror(throwingStorage())).toBeNull();
    expect(readThemeMirror(null)).toBeNull();
  });
});

describe('bootTheme', () => {
  const root = document.documentElement;

  it('writes the mirrored light or dark theme as data-theme', () => {
    bootTheme(root, memoryStorage({ [THEME_MIRROR_KEY]: 'dark' }), () => false);

    expect(root.getAttribute('data-theme')).toBe('dark');
  });

  it('resolves a mirrored system setting with the system preference', () => {
    bootTheme(root, memoryStorage({ [THEME_MIRROR_KEY]: 'system' }), () => true);

    expect(root.getAttribute('data-theme')).toBe('dark');
  });

  it('leaves data-theme unset without a mirror, so theme.css follows the system', () => {
    bootTheme(root, memoryStorage(), () => true);

    expect(root.hasAttribute('data-theme')).toBe(false);
  });

  it('works with the defaults of the page (jsdom has no matchMedia: a light system)', () => {
    localStorage.setItem(THEME_MIRROR_KEY, 'system');

    bootTheme(root);

    expect(root.getAttribute('data-theme')).toBe('light');
  });
});
