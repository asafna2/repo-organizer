import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { Repo } from '@/shared/db/types';
import {
  DEFAULT_FILTERS,
  applyFilters,
  createFilterPredicate,
  languageFacets,
  matchesFilters,
  type RepoFilters,
  type TriState,
} from './filters';
import { toRepoView, type RepoView } from './repo-view';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach((child: unknown) => deepFreeze(child));
    Object.freeze(value);
  }
  return value;
}

function view(overrides: Partial<Repo>): RepoView {
  return toRepoView(sampleRepo(overrides));
}

function ids(views: readonly RepoView[], filters: Partial<RepoFilters>): readonly number[] {
  return applyFilters(views, { ...DEFAULT_FILTERS, ...filters }).map((item) => item.id);
}

describe('DEFAULT_FILTERS', () => {
  it('keeps every active repository and hides gone ones (PRD 3.5)', () => {
    const views = [
      view({ id: 1, isFork: true, isArchived: true, isPrivate: true }),
      view({ id: 2 }),
      view({ id: 3, status: 'gone', goneAt: '2026-10-01T00:00:00Z' }),
    ];

    expect(ids(views, {})).toEqual([1, 2]);
  });
});

describe('tri-state filters', () => {
  type TriFilterName = 'fork' | 'archived' | 'private' | 'gone';
  const cases: readonly [TriFilterName, (on: boolean) => Partial<Repo>][] = [
    ['fork', (on) => ({ isFork: on })],
    ['archived', (on) => ({ isArchived: on })],
    ['private', (on) => ({ isPrivate: on })],
    ['gone', (on) => ({ status: on ? 'gone' : 'active' })],
  ];

  it.each(cases)(
    '%s: any keeps both, only keeps those with it, exclude those without',
    (name, set) => {
      const views = [view({ id: 1, ...set(true) }), view({ id: 2, ...set(false) })];
      const pick = (state: TriState) => ids(views, { [name]: state });

      expect(pick('any')).toEqual([1, 2]);
      expect(pick('only')).toEqual([1]);
      expect(pick('exclude')).toEqual([2]);
    },
  );
});

describe('language filter', () => {
  const views = [
    view({ id: 1, language: 'TypeScript' }),
    view({ id: 2, language: 'Go' }),
    view({ id: 3, language: null }),
    view({ id: 4, language: 'Rust' }),
  ];

  it('keeps repositories in any of the chosen languages', () => {
    expect(ids(views, { languages: ['Go', 'TypeScript'] })).toEqual([1, 2]);
  });

  it('compares languages without case', () => {
    expect(ids(views, { languages: ['typescript', 'RUST'] })).toEqual([1, 4]);
  });

  it('drops repositories without a language once a language is chosen', () => {
    expect(ids(views, { languages: ['Go'] })).not.toContain(3);
  });

  it('keeps every language when none is chosen', () => {
    expect(ids(views, { languages: [] })).toEqual([1, 2, 3, 4]);
  });
});

describe('source filter', () => {
  const views = [
    view({ id: 1, sources: { starred: true, owned: false } }),
    view({ id: 2, sources: { starred: false, owned: true } }),
    view({ id: 3, sources: { starred: true, owned: true } }),
    view({ id: 4, sources: { starred: false, owned: false } }),
  ];

  it('keeps starred repositories, owned ones too when they are also starred', () => {
    expect(ids(views, { sources: ['starred'] })).toEqual([1, 3]);
  });

  it('keeps owned repositories', () => {
    expect(ids(views, { sources: ['owned'] })).toEqual([2, 3]);
  });

  it('keeps repositories from either chosen source', () => {
    expect(ids(views, { sources: ['starred', 'owned'] })).toEqual([1, 2, 3]);
  });

  it('keeps every source when none is chosen', () => {
    expect(ids(views, { sources: [] })).toEqual([1, 2, 3, 4]);
  });
});

describe('combined filters', () => {
  it('keeps only repositories that pass every filter', () => {
    const views = [
      view({ id: 1, language: 'Go', isFork: false, sources: { starred: true, owned: false } }),
      view({ id: 2, language: 'Go', isFork: true, sources: { starred: true, owned: false } }),
      view({ id: 3, language: 'Rust', isFork: false, sources: { starred: true, owned: false } }),
      view({ id: 4, language: 'Go', isFork: false, sources: { starred: false, owned: true } }),
    ];

    expect(ids(views, { languages: ['Go'], fork: 'exclude', sources: ['starred'] })).toEqual([1]);
  });

  it('matchesFilters and the compiled predicate agree', () => {
    const fork = view({ id: 1, isFork: true });
    const filters = { ...DEFAULT_FILTERS, fork: 'exclude' as const };

    expect(matchesFilters(fork, filters)).toBe(false);
    expect(matchesFilters(fork, DEFAULT_FILTERS)).toBe(true);
    expect(createFilterPredicate(filters)(fork)).toBe(false);
  });

  it('returns a new array and never changes frozen input', () => {
    const views = deepFreeze([view({ id: 1 }), view({ id: 2, isFork: true })]);
    const filters = deepFreeze({ ...DEFAULT_FILTERS, languages: ['TypeScript'] });
    const before = structuredClone(views);

    const result = applyFilters(views, filters);

    expect(result).not.toBe(views);
    expect(result.map((item) => item.id)).toEqual([1, 2]);
    expect(views).toEqual(before);
  });
});

describe('languageFacets', () => {
  it('counts each language, most used first and then by name, without the unknown ones', () => {
    const views = [
      view({ id: 1, language: 'Rust' }),
      view({ id: 2, language: 'Go' }),
      view({ id: 3, language: 'TypeScript' }),
      view({ id: 4, language: 'Go' }),
      view({ id: 5, language: null }),
      view({ id: 6, language: 'C++' }),
      view({ id: 7, language: 'TypeScript' }),
    ];

    expect(languageFacets(views)).toEqual([
      { language: 'Go', count: 2 },
      { language: 'TypeScript', count: 2 },
      { language: 'C++', count: 1 },
      { language: 'Rust', count: 1 },
    ]);
  });

  it('has no facets without repositories', () => {
    expect(languageFacets([])).toEqual([]);
  });
});
