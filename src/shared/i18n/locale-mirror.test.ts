// @vitest-environment jsdom
// Perf (2026-11-12, the user's report of a slow popup): the interface language is mirrored to
// localStorage like the theme, so an extension page knows it before the stored settings load: the
// popup draws its frame at once, and theme-boot.js lays the page out in the right direction
// before the first paint.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LOCALE_MIRROR_KEY,
  bootLocale,
  readLocaleMirror,
  writeLocaleMirror,
} from './locale-mirror';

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
  document.documentElement.setAttribute('lang', 'he');
  document.documentElement.setAttribute('dir', 'rtl');
  localStorage.clear();
});

describe('the locale mirror', () => {
  it('writes and reads the language under one localStorage key', () => {
    const storage = memoryStorage();

    writeLocaleMirror('en', storage);

    expect(storage.getItem(LOCALE_MIRROR_KEY)).toBe('en');
    expect(readLocaleMirror(storage)).toBe('en');
  });

  it('uses the page localStorage by default', () => {
    writeLocaleMirror('en');

    expect(localStorage.getItem(LOCALE_MIRROR_KEY)).toBe('en');
    expect(readLocaleMirror()).toBe('en');
  });

  it('reads nothing, or a value that is not a language, as no mirror', () => {
    expect(readLocaleMirror(memoryStorage())).toBeNull();
    expect(readLocaleMirror(memoryStorage({ [LOCALE_MIRROR_KEY]: 'fr' }))).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    expect(() => {
      writeLocaleMirror('en', throwingStorage());
    }).not.toThrow();
    expect(readLocaleMirror(throwingStorage())).toBeNull();
    expect(readLocaleMirror(null)).toBeNull();
  });

  it('sets the language and the direction of a page from the mirror', () => {
    const root = document.documentElement;

    bootLocale(root, memoryStorage({ [LOCALE_MIRROR_KEY]: 'en' }));
    expect([root.getAttribute('lang'), root.getAttribute('dir')]).toEqual(['en', 'ltr']);

    bootLocale(root, memoryStorage({ [LOCALE_MIRROR_KEY]: 'he' }));
    expect([root.getAttribute('lang'), root.getAttribute('dir')]).toEqual(['he', 'rtl']);
  });

  it('leaves the page as its HTML says without a mirror', () => {
    const root = document.documentElement;

    bootLocale(root, memoryStorage());

    expect([root.getAttribute('lang'), root.getAttribute('dir')]).toEqual(['he', 'rtl']);
  });

  // Code review P-L8: reaching localStorage at all can throw (blocked site data: SecurityError).
  it('never throws when the page refuses localStorage itself', () => {
    localStorage.setItem(LOCALE_MIRROR_KEY, 'en');
    const refused = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    });
    const root = document.documentElement;
    try {
      expect(readLocaleMirror()).toBeNull();
      expect(() => {
        writeLocaleMirror('en');
      }).not.toThrow();
      bootLocale(root);

      expect([root.getAttribute('lang'), root.getAttribute('dir')]).toEqual(['he', 'rtl']);
    } finally {
      refused.mockRestore();
    }
  });
});
