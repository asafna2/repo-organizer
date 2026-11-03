import { describe, expect, it } from 'vitest';
import { en } from './en';
import { he } from './he';
import type { MessageCatalog } from './types';

// Phase 5 review L9: the messages live in one module per feature (catalog/<feature>.en.ts and
// catalog/<feature>.he.ts), spread together into `en` and `he`. A spread lets a later module
// override a key of an earlier one silently, and a module left out of the spread compiles, so
// these tests find every module on disk and count their keys.
type Namespaces = Readonly<Record<string, Readonly<Record<string, MessageCatalog>>>>;

const englishFiles: Namespaces = import.meta.glob('./catalog/*.en.ts', { eager: true });
const hebrewFiles: Namespaces = import.meta.glob('./catalog/*.he.ts', { eager: true });

/** The feature of a module path: `./catalog/follow-ups.en.ts` gives `follow-ups`. */
function featureOf(path: string): string {
  return path.replace(/^\.\/catalog\//u, '').replace(/\.(?:en|he)\.ts$/u, '');
}

/** Each module's one exported catalog, by feature. */
function modulesOf(files: Namespaces): ReadonlyMap<string, MessageCatalog> {
  return new Map(
    Object.entries(files).flatMap(([path, namespace]) =>
      Object.values(namespace).map((catalog) => [featureOf(path), catalog] as const),
    ),
  );
}

const english = modulesOf(englishFiles);
const hebrew = modulesOf(hebrewFiles);

const keysOf = (modules: ReadonlyMap<string, MessageCatalog>) =>
  [...modules.values()].flatMap((catalog) => Object.keys(catalog)).toSorted();

describe('the catalog modules', () => {
  it('are split per feature, with one catalog exported by each module', () => {
    expect(english.size).toBeGreaterThan(1);
    expect(english.size).toBe(Object.keys(englishFiles).length);
    expect(hebrew.size).toBe(Object.keys(hebrewFiles).length);
  });

  it('pair every English module with a Hebrew module of the same feature', () => {
    expect([...hebrew.keys()].toSorted()).toEqual([...english.keys()].toSorted());
  });

  it('give every key of the English catalog to exactly one English module', () => {
    expect(keysOf(english)).toEqual(Object.keys(en).toSorted());
  });

  it('give every key of the Hebrew catalog to exactly one Hebrew module', () => {
    expect(keysOf(hebrew)).toEqual(Object.keys(he).toSorted());
  });

  it('keep the keys of each feature the same in both languages', () => {
    const differences = [...english].flatMap(([feature, catalog]) => {
      const pair = hebrew.get(feature) ?? {};
      const same =
        Object.keys(pair).toSorted().join('\n') === Object.keys(catalog).toSorted().join('\n');
      return same ? [] : [feature];
    });

    expect(differences).toEqual([]);
  });
});
