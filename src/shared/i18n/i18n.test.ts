import { describe, expect, it } from 'vitest';
import { direction } from './direction';
import { en, type MessageKey, type Messages } from './en';
import { he } from './he';
import { DEFAULT_LOCALE, LOCALES, isLocale, nextLocale } from './locale';
import { catalogs, createTranslator } from './translate';
import type { MessageValue } from './types';

const KEYS = Object.keys(en) as readonly MessageKey[];

// U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE around a string parameter.
const isolated = (text: string) => `⁨${text}⁩`;

/** The {placeholder} names of a text, sorted and joined. */
function names(text: string | undefined): string {
  return Array.from((text ?? '').matchAll(/\{(\w+)\}/g), (match) => match[1] ?? '')
    .toSorted()
    .join(',');
}

/**
 * Where the placeholders of one key differ between two catalogs. Plain messages must match.
 * Plural messages must match in their "other" forms, and every form may use only those names.
 */
function placeholderProblems(first: MessageValue, second: MessageValue): readonly string[] {
  if (typeof first === 'string' && typeof second === 'string') {
    return names(first) === names(second) ? [] : ['text'];
  }
  if (typeof first === 'string' || typeof second === 'string') {
    return ['shape'];
  }
  const allowed = new Set(names(first.other).split(','));
  const stray = [first, second].flatMap((forms) =>
    Object.entries(forms).filter(([, text]) =>
      names(text)
        .split(',')
        .some((name) => name !== '' && !allowed.has(name)),
    ),
  );
  return [
    ...(names(first.other) === names(second.other) ? [] : ['other']),
    ...stray.map(([form]) => form),
  ];
}

describe('message catalogs', () => {
  it('have exactly the same keys in English and Hebrew', () => {
    expect(Object.keys(he).toSorted()).toEqual(Object.keys(en).toSorted());
  });

  it('use the same shape for every key: a plain message or plural forms', () => {
    const shapes = (catalog: Messages) =>
      KEYS.map((key) => (typeof catalog[key] === 'string' ? 'plain' : 'plural'));

    expect(shapes(he)).toEqual(shapes(en));
  });

  it('have no empty message', () => {
    const texts = [en, he].flatMap((catalog: Messages) =>
      KEYS.flatMap((key) => {
        const message = catalog[key];
        return typeof message === 'string' ? [message] : Object.values(message);
      }),
    );

    expect(texts.filter((text) => text.trim() === '')).toEqual([]);
  });

  it('use the same {placeholders} in Hebrew and English, in every plural form too', () => {
    const problems = KEYS.flatMap((key) =>
      placeholderProblems(en[key], he[key]).map((part) => `${key}: ${part}`),
    );

    expect(problems).toEqual([]);
  });

  it.each(LOCALES)('give every plural message each plural category of %s', (locale) => {
    const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    const catalog = catalogs[locale];
    const missing = KEYS.flatMap((key) => {
      const message = catalog[key];
      return typeof message === 'string'
        ? []
        : categories
            .filter((category) => !Object.hasOwn(message, category))
            .map((category) => `${key}.${category}`);
    });

    expect(missing).toEqual([]);
  });

  it('cannot compile without every English key, or with a key English lacks', () => {
    // @ts-expect-error -- a catalog that lacks English keys is a compile error
    const missing: Messages = { 'app.name': 'Repo Organizer for GitHub' };
    // @ts-expect-error -- a key that English does not define is a compile error
    const extra: Messages = { ...he, 'no.such.key': 'x' };
    // @ts-expect-error -- plural forms cannot turn into a plain message
    const flattened: Messages = { ...he, 'repos.count': 'x' };

    expect([missing, extra, flattened]).toHaveLength(3);
  });
});

describe('the placeholder comparison itself', () => {
  it('finds a renamed placeholder in a plain message', () => {
    expect(placeholderProblems('Version {version}', 'גרסה {ver}')).toEqual(['text']);
  });

  it('finds a renamed placeholder in the "other" form', () => {
    expect(placeholderProblems({ other: '{count} items' }, { other: '{n} פריטים' })).toEqual([
      'other',
      'other',
    ]);
  });

  it('finds a plural form that uses a name its "other" form lacks', () => {
    expect(
      placeholderProblems({ one: 'one {name}', other: '{count}' }, { other: '{count}' }),
    ).toEqual(['one']);
  });

  it('accepts forms that leave a placeholder out, like "1 repository"', () => {
    expect(
      placeholderProblems(
        { one: '1 repository', other: '{count} repositories' },
        {
          one: 'ריפו אחד',
          two: 'שני ריפוזיטוריז',
          other: '{count} ריפוזיטוריז',
        },
      ),
    ).toEqual([]);
  });
});

describe('locales', () => {
  it('offer Hebrew and English, with English as the default (D8, since 2026-12-28)', () => {
    expect(LOCALES).toEqual(['he', 'en']);
    expect(DEFAULT_LOCALE).toBe('en');
  });

  it('recognise supported locale codes only', () => {
    expect(isLocale('he')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale('HE')).toBe(false);
    expect(isLocale(42)).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it('cycle to the next locale for the language toggle', () => {
    expect(nextLocale('he')).toBe('en');
    expect(nextLocale('en')).toBe('he');
  });
});

describe('direction', () => {
  it('is right-to-left for Hebrew', () => {
    expect(direction('he')).toBe('rtl');
  });

  it('is left-to-right for English', () => {
    expect(direction('en')).toBe('ltr');
  });
});

describe('createTranslator', () => {
  const tEn = createTranslator('en');
  const tHe = createTranslator('he');

  it('returns the message of its locale', () => {
    expect(tEn('app.tagline')).toBe(en['app.tagline']);
    expect(tHe('app.tagline')).toBe(he['app.tagline']);
  });

  it('fills placeholders from the parameters, isolating string values for bidi text', () => {
    expect(tEn('app.version', { version: '0.1.0' })).toBe(`Version ${isolated('0.1.0')}`);
    expect(tHe('app.version', { version: 'v0.1.0-beta' })).toBe(`גרסה ${isolated('v0.1.0-beta')}`);
  });

  it('leaves a placeholder without a value visible', () => {
    expect(tEn('app.version')).toBe('Version {version}');
    expect(tEn('app.version', { other: 'x' })).toBe('Version {version}');
  });

  it('ignores names that only the object prototype has', () => {
    const t = createTranslator('en', { ...en, 'app.version': 'Version {toString}' });

    expect(t('app.version', {})).toBe('Version {toString}');
  });

  it('formats numbers for the locale', () => {
    expect(tEn('repos.count', { count: 1234 })).toBe('1,234 repositories');
  });

  it('chooses English plural forms with Intl.PluralRules', () => {
    expect(tEn('repos.count', { count: 0 })).toBe('0 repositories');
    expect(tEn('repos.count', { count: 1 })).toBe('1 repository');
    expect(tEn('repos.count', { count: 2 })).toBe('2 repositories');
  });

  it('chooses Hebrew plural forms, including the dual', () => {
    expect(tHe('repos.count', { count: 1 })).toBe('ריפו אחד');
    expect(tHe('repos.count', { count: 2 })).toBe('שני ריפוזיטוריז');
    expect(tHe('repos.count', { count: 3 })).toBe('3 ריפוזיטוריז');
  });

  it('uses the "other" form without a numeric count', () => {
    expect(tEn('repos.count')).toBe('{count} repositories');
    expect(tEn('repos.count', { count: 'many' })).toBe(`${isolated('many')} repositories`);
  });

  it('falls back to the "other" form when a catalog lacks the plural category', () => {
    const t = createTranslator('he', { ...he, 'repos.count': { other: '{count} פריטים' } });

    expect(t('repos.count', { count: 2 })).toBe('2 פריטים');
  });
});
