import { describe, expect, it } from 'vitest';
import { direction } from './direction';
import { en, type MessageKey, type Messages } from './en';
import { he } from './he';
import { DEFAULT_LOCALE, LOCALES, isLocale, nextLocale } from './locale';
import { createTranslator } from './translate';

const KEYS = Object.keys(en) as readonly MessageKey[];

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

describe('locales', () => {
  it('offer Hebrew and English, with Hebrew as the default', () => {
    expect(LOCALES).toEqual(['he', 'en']);
    expect(DEFAULT_LOCALE).toBe('he');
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

  it('fills placeholders from the parameters', () => {
    expect(tEn('app.version', { version: '0.1.0' })).toBe('Version 0.1.0');
    expect(tHe('app.version', { version: '0.1.0' })).toBe('גרסה 0.1.0');
  });

  it('leaves a placeholder without a value visible', () => {
    expect(tEn('app.version')).toBe('Version {version}');
    expect(tEn('app.version', { other: 'x' })).toBe('Version {version}');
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
    expect(tEn('repos.count', { count: 'many' })).toBe('many repositories');
  });

  it('falls back to the "other" form when a catalog lacks the plural category', () => {
    const t = createTranslator('he', { ...he, 'repos.count': { other: '{count} פריטים' } });

    expect(t('repos.count', { count: 2 })).toBe('2 פריטים');
  });
});
