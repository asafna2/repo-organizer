import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { Repo } from '@/shared/db/types';
import { DEFAULT_FILTERS } from './filters';
import { DEFAULT_QUERY, type RepoQuery } from './query-state';
import { toRepoView, type RepoView } from './repo-view';
import {
  MAX_QUERY_TOKENS,
  matchesText,
  normalizeSearchText,
  queryRepos,
  searchRepos,
  tokenize,
} from './search';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach((child: unknown) => deepFreeze(child));
    Object.freeze(value);
  }
  return value;
}

const char = (codePoint: number): string => String.fromCodePoint(codePoint);
const SHEVA = char(0x05b0);
const QAMATS = char(0x05b8);
const HOLAM = char(0x05b9);
const DAGESH = char(0x05bc);
const SHIN_DOT = char(0x05c1);
const TIPCHA = char(0x0596);
const MAQAF = char(0x05be);
const GERESH = char(0x05f3);
const GERSHAYIM = char(0x05f4);
const RLM = char(0x200f);
const LRM = char(0x200e);
const ZERO_WIDTH_SPACE = char(0x200b);

/** "shalom" with niqqud: qamats and shin dot on the shin, holam on the vav. */
const SHALOM_POINTED = `ש${QAMATS}${SHIN_DOT}לו${HOLAM}ם`;

function view(overrides: Partial<Repo>): RepoView {
  return toRepoView(sampleRepo(overrides));
}

function ids(views: readonly RepoView[]): readonly number[] {
  return views.map((item) => item.id);
}

describe('normalizeSearchText', () => {
  it('lower-cases text and drops Latin accents', () => {
    expect(normalizeSearchText('Café CRÈME Ünïcode')).toBe('cafe creme unicode');
  });

  it('drops Hebrew niqqud and cantillation marks', () => {
    expect(normalizeSearchText(SHALOM_POINTED)).toBe(normalizeSearchText('שלום'));
    expect(normalizeSearchText(`ב${SHEVA}${DAGESH}ראש${TIPCHA}ית`)).toBe('בראשית');
  });

  it('folds the five Hebrew final letters to their regular form', () => {
    expect(normalizeSearchText('ךםןףץ')).toBe('כמנפצ');
    expect(normalizeSearchText('שלום')).toBe('שלומ');
  });

  it('turns maqaf, geresh and gershayim into ASCII punctuation', () => {
    expect(normalizeSearchText(`בית${MAQAF}ספר צה${GERSHAYIM}ל ג${GERESH}`)).toBe(
      `בית-ספר צה"ל ג'`,
    );
  });

  it('drops bidi marks and zero-width characters', () => {
    expect(normalizeSearchText(`${RLM}שלום${LRM}${ZERO_WIDTH_SPACE}`)).toBe('שלומ');
  });

  it('decomposes full-width letters, ligatures and Hebrew presentation forms', () => {
    expect(normalizeSearchText('ＲＥＡＣＴ')).toBe('react');
    expect(normalizeSearchText(`${char(0xfb01)}le`)).toBe('file');
    expect(normalizeSearchText(char(0xfb20))).toBe('ע');
    expect(normalizeSearchText(char(0xfb2e))).toBe('א');
  });
});

describe('tokenize', () => {
  it('splits on any whitespace and drops empty tokens', () => {
    expect(tokenize(`  React\thooks\n${char(0x00a0)}`)).toEqual(['react', 'hooks']);
  });

  it('keeps each token once', () => {
    expect(tokenize('go Go GO')).toEqual(['go']);
  });

  it('normalizes tokens the same way as the text they match', () => {
    expect(tokenize(`${SHALOM_POINTED} עולם`)).toEqual(['שלומ', 'עולמ']);
  });

  it('ignores tokens past MAX_QUERY_TOKENS', () => {
    const words = Array.from({ length: MAX_QUERY_TOKENS + 4 }, (_, index) => `w${String(index)}`);

    expect(tokenize(words.join(' '))).toEqual(words.slice(0, MAX_QUERY_TOKENS));
  });

  it('has no tokens for an empty or blank query', () => {
    expect(tokenize('')).toEqual([]);
    expect(tokenize(' \t ')).toEqual([]);
  });
});

describe('text search', () => {
  const views = [
    view({
      id: 1,
      fullName: 'example-org/react-hooks',
      description: 'Hooks for React apps',
      topics: ['react', 'hooks'],
    }),
    view({
      id: 2,
      fullName: 'example-user/book-shelf',
      description: 'כלים לניהול ספרים בבית',
      topics: ['books'],
    }),
    view({
      id: 3,
      fullName: 'example-org/trees',
      description: 'עצים בינאריים ומבני נתונים',
      topics: ['data-structures'],
    }),
    view({ id: 4, fullName: 'example-user/greeting', description: SHALOM_POINTED, topics: [] }),
  ];
  const find = (text: string) => ids(searchRepos(views, text));

  it('needs every token to match (AND)', () => {
    expect(find('react hooks')).toEqual([1]);
    expect(find('react books')).toEqual([]);
  });

  it('matches the name, the description and the topics', () => {
    expect(find('book-shelf')).toEqual([2]);
    expect(find('apps')).toEqual([1]);
    expect(find('data-structures')).toEqual([3]);
  });

  it('matches without case and on parts of words', () => {
    expect(find('REACT')).toEqual([1]);
    expect(find('struct')).toEqual([3]);
  });

  it('never matches a token across two fields', () => {
    expect(find('hookshooks')).toEqual([]);
  });

  it('finds Hebrew words and their beginnings', () => {
    expect(find('ספרים')).toEqual([2]);
    expect(find('ספר')).toEqual([2]);
    expect(find('נתונים')).toEqual([3]);
  });

  it('finds a word typed with a final letter inside a longer word ("עץ" finds "עצים")', () => {
    expect(find('עץ')).toEqual([3]);
  });

  it('matches pointed and unpointed Hebrew both ways', () => {
    expect(find('שלום')).toEqual([4]);
    expect(find(SHALOM_POINTED)).toEqual([4]);
  });

  it('mixes Hebrew and English tokens', () => {
    expect(find('books ספרים')).toEqual([2]);
  });

  it('keeps every view for an empty query', () => {
    expect(find('')).toEqual([1, 2, 3, 4]);
  });

  it('matchesText takes any object with search text', () => {
    expect(matchesText({ searchText: 'alpha beta' }, ['beta', 'alp'])).toBe(true);
    expect(matchesText({ searchText: 'alpha beta' }, ['gamma'])).toBe(false);
    expect(matchesText({ searchText: 'alpha' }, [])).toBe(true);
  });
});

describe('queryRepos', () => {
  const views = [
    view({ id: 1, fullName: 'example-org/cli-tools', stargazersCount: 5, language: 'Go' }),
    view({ id: 2, fullName: 'example-org/cli-fork', stargazersCount: 50, isFork: true }),
    view({ id: 3, fullName: 'example-user/cli-kit', stargazersCount: 500, language: 'Go' }),
    view({ id: 4, fullName: 'example-user/web-app', stargazersCount: 90, language: 'Go' }),
    view({
      id: 5,
      fullName: 'example-user/cli-old',
      stargazersCount: 900,
      language: 'Go',
      status: 'gone',
      goneAt: '2026-10-01T00:00:00Z',
    }),
  ];

  it('filters, searches and sorts in one call', () => {
    const query: RepoQuery = {
      text: 'cli',
      filters: { ...DEFAULT_FILTERS, fork: 'exclude', languages: ['Go'] },
      sort: { key: 'stars', direction: 'desc' },
    };

    expect(ids(queryRepos(views, query))).toEqual([3, 1]);
  });

  it('hides gone repositories and sorts by starred date with the default query', () => {
    const dated = [
      view({ id: 1, starredAt: '2026-01-01T00:00:00Z' }),
      view({ id: 2, starredAt: '2026-03-01T00:00:00Z', status: 'gone' }),
      view({ id: 3, starredAt: '2026-02-01T00:00:00Z' }),
    ];

    expect(ids(queryRepos(dated, DEFAULT_QUERY))).toEqual([3, 1]);
  });

  it('shows gone repositories in the gone filter', () => {
    const query: RepoQuery = { ...DEFAULT_QUERY, filters: { ...DEFAULT_FILTERS, gone: 'only' } };

    expect(ids(queryRepos(views, query))).toEqual([5]);
  });

  it('returns a new array and never changes frozen input', () => {
    const frozen = deepFreeze([...views]);
    const query = deepFreeze({ ...DEFAULT_QUERY, text: 'cli' });
    const before = structuredClone(frozen);

    const result = queryRepos(frozen, query);

    expect(result).not.toBe(frozen);
    expect(frozen).toEqual(before);
  });
});
