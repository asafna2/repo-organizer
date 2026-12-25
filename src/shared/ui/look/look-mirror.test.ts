// @vitest-environment jsdom
// D64: the look (the new one or the original) is mirrored to localStorage like the theme and the
// language, so theme-boot.js writes data-look on <html> before the first paint. Without a usable
// mirror the default applies, the new look, as it does in a fresh profile.
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK_ATTRIBUTE, LOOKS, applyLook, isLook } from './look';
import { LOOK_MIRROR_KEY, bootLook, readLookMirror, writeLookMirror } from './look-mirror';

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
  document.documentElement.removeAttribute(LOOK_ATTRIBUTE);
  localStorage.clear();
});

describe('the look', () => {
  it('is the new look or the original one, the new look by default', () => {
    expect(LOOKS).toEqual(['new', 'original']);
    expect(DEFAULT_LOOK).toBe('new');
    expect(LOOK_ATTRIBUTE).toBe('data-look');
  });

  it('knows its own values only', () => {
    expect(isLook('new')).toBe(true);
    expect(isLook('original')).toBe(true);
    expect(isLook('retro')).toBe(false);
    expect(isLook('')).toBe(false);
    expect(isLook(null)).toBe(false);
    expect(isLook(undefined)).toBe(false);
    expect(isLook(1)).toBe(false);
  });

  it('is written to data-look on the root it is given', () => {
    const root = document.createElement('div');

    applyLook('original', root);

    expect(root.getAttribute(LOOK_ATTRIBUTE)).toBe('original');
  });
});

describe('the look mirror', () => {
  it('writes and reads the look under one localStorage key', () => {
    const storage = memoryStorage();

    writeLookMirror('original', storage);

    expect(LOOK_MIRROR_KEY).toBe('ro.look');
    expect(storage.getItem(LOOK_MIRROR_KEY)).toBe('original');
    expect(readLookMirror(storage)).toBe('original');
  });

  it('uses the page localStorage by default', () => {
    writeLookMirror('original');

    expect(localStorage.getItem(LOOK_MIRROR_KEY)).toBe('original');
    expect(readLookMirror()).toBe('original');
  });

  it('reads nothing, or a value that is not a look, as no mirror', () => {
    expect(readLookMirror(memoryStorage())).toBeNull();
    expect(readLookMirror(memoryStorage({ [LOOK_MIRROR_KEY]: 'retro' }))).toBeNull();
  });

  it('never throws when storage is blocked or missing', () => {
    expect(() => {
      writeLookMirror('new', throwingStorage());
    }).not.toThrow();
    expect(() => {
      writeLookMirror('new', null);
    }).not.toThrow();
    expect(readLookMirror(throwingStorage())).toBeNull();
    expect(readLookMirror(null)).toBeNull();
  });
});

describe('bootLook', () => {
  it('writes data-look from the mirror before the first paint', () => {
    bootLook(document.documentElement, memoryStorage({ [LOOK_MIRROR_KEY]: 'original' }));

    expect(document.documentElement.getAttribute(LOOK_ATTRIBUTE)).toBe('original');
  });

  it('reads the page localStorage by default', () => {
    localStorage.setItem(LOOK_MIRROR_KEY, 'original');

    bootLook(document.documentElement);

    expect(document.documentElement.getAttribute(LOOK_ATTRIBUTE)).toBe('original');
  });

  it('writes the new look when nothing usable is mirrored, as a fresh profile opens', () => {
    const roots = [memoryStorage(), memoryStorage({ [LOOK_MIRROR_KEY]: 'retro' })].map(
      (storage) => {
        const root = document.createElement('html');
        bootLook(root, storage);
        return root.getAttribute(LOOK_ATTRIBUTE);
      },
    );
    const blocked = document.createElement('html');
    bootLook(blocked, throwingStorage());
    const none = document.createElement('html');
    bootLook(none, null);

    expect(roots).toEqual(['new', 'new']);
    expect(blocked.getAttribute(LOOK_ATTRIBUTE)).toBe('new');
    expect(none.getAttribute(LOOK_ATTRIBUTE)).toBe('new');
  });
});
