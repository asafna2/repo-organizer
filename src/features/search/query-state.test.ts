import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS } from './filters';
import {
  DEFAULT_QUERY,
  DEFAULT_ROUTE,
  QUERY_LIMITS,
  formatHash,
  isDefaultQuery,
  parseHash,
  parseQuery,
  serializeQuery,
  type RepoQuery,
} from './query-state';
import { DEFAULT_SORT } from './sort';

const FULL_QUERY: RepoQuery = {
  text: 'react ספרים',
  filters: {
    fork: 'exclude',
    archived: 'only',
    private: 'exclude',
    gone: 'any',
    languages: ['TypeScript', 'C++'],
    sources: ['starred', 'owned'],
    tags: [],
    tagMode: 'any',
    untagged: false,
    folder: null,
    unsorted: false,
    owner: null,
    notInList: false,
    due: 'any',
    forkBehind: false,
  },
  sort: { key: 'stars', direction: 'asc' },
};

function withFilters(filters: Partial<RepoQuery['filters']>): RepoQuery {
  return { ...DEFAULT_QUERY, filters: { ...DEFAULT_FILTERS, ...filters } };
}

describe('DEFAULT_QUERY', () => {
  it('is no text, the default filters and the newest stars first', () => {
    expect(DEFAULT_QUERY).toEqual({ text: '', filters: DEFAULT_FILTERS, sort: DEFAULT_SORT });
    expect(isDefaultQuery(DEFAULT_QUERY)).toBe(true);
  });

  it('writes no parameters and the bare route', () => {
    expect(serializeQuery(DEFAULT_QUERY)).toBe('');
    expect(formatHash('/', DEFAULT_QUERY)).toBe('#/');
  });
});

describe('serializeQuery', () => {
  it('writes only changed values, in a fixed order, with readable commas', () => {
    expect(serializeQuery(FULL_QUERY)).toBe(
      'q=react%20%D7%A1%D7%A4%D7%A8%D7%99%D7%9D&sort=stars&dir=asc&source=starred,owned' +
        '&lang=TypeScript,C%2B%2B&fork=exclude&archived=only&private=exclude&gone=any',
    );
  });

  it('leaves out the direction when it is the default of the sort key', () => {
    const byName: RepoQuery = { ...DEFAULT_QUERY, sort: { key: 'name', direction: 'asc' } };
    const byNameDesc: RepoQuery = { ...DEFAULT_QUERY, sort: { key: 'name', direction: 'desc' } };
    const oldestStars: RepoQuery = {
      ...DEFAULT_QUERY,
      sort: { key: 'starred', direction: 'asc' },
    };

    expect(serializeQuery(byName)).toBe('sort=name');
    expect(serializeQuery(byNameDesc)).toBe('sort=name&dir=desc');
    expect(serializeQuery(oldestStars)).toBe('dir=asc');
  });

  it('escapes characters that would break the hash', () => {
    const query: RepoQuery = { ...DEFAULT_QUERY, text: 'a&b=c#d%e+f?' };

    expect(serializeQuery(query)).toBe('q=a%26b%3Dc%23d%25e%2Bf%3F');
    expect(parseQuery(serializeQuery(query)).text).toBe('a&b=c#d%e+f?');
  });

  it('marks any changed query as not the default', () => {
    expect(isDefaultQuery(withFilters({ fork: 'only' }))).toBe(false);
    expect(isDefaultQuery({ ...DEFAULT_QUERY, text: ' ' })).toBe(false);
  });
});

describe('parseQuery', () => {
  it('reads back what serializeQuery wrote, Hebrew text included', () => {
    expect(parseQuery(serializeQuery(FULL_QUERY))).toEqual(FULL_QUERY);
  });

  it('accepts URLSearchParams or a string, with or without a leading question mark', () => {
    const params = new URLSearchParams([['q', 'שלום עולם']]);

    expect(parseQuery(params).text).toBe('שלום עולם');
    expect(parseQuery('?q=hooks').text).toBe('hooks');
    expect(parseQuery('q=react+hooks').text).toBe('react hooks');
  });

  it('gives the default query for no parameters', () => {
    expect(parseQuery('')).toEqual(DEFAULT_QUERY);
  });

  it('uses the default direction of the key when none is given', () => {
    expect(parseQuery('sort=name').sort).toEqual({ key: 'name', direction: 'asc' });
    expect(parseQuery('sort=stars').sort).toEqual({ key: 'stars', direction: 'desc' });
    expect(parseQuery('dir=asc').sort).toEqual({ key: 'starred', direction: 'asc' });
  });

  it('falls back to the default of each invalid value and keeps the valid ones', () => {
    const query = parseQuery(
      'sort=popularity&dir=up&fork=yes&archived=only&private=1&gone=sometimes&q=ok',
    );

    expect(query).toEqual({
      text: 'ok',
      filters: { ...DEFAULT_FILTERS, archived: 'only' },
      sort: DEFAULT_SORT,
    });
  });

  it('ignores unknown parameters and reads the first of a repeated one', () => {
    expect(parseQuery('token=abc&page=2&__proto__=x&constructor=y')).toEqual(DEFAULT_QUERY);
    expect(parseQuery('q=first&q=second').text).toBe('first');
  });

  it('cuts text at the size limit without splitting a character', () => {
    const long = 'a'.repeat(QUERY_LIMITS.textLength + 50);
    const emojiAtLimit = `${'b'.repeat(QUERY_LIMITS.textLength - 1)}${String.fromCodePoint(0x1f600)}`;

    expect(parseQuery(new URLSearchParams([['q', long]])).text).toHaveLength(200);
    expect(parseQuery(new URLSearchParams([['q', emojiAtLimit]])).text).toBe(
      'b'.repeat(QUERY_LIMITS.textLength - 1),
    );
  });

  it('cleans the language list: trimmed, short names only, each once, at most 20', () => {
    const many = Array.from({ length: 30 }, (_, index) => `Lang${String(index)}`);
    const tooLong = 'x'.repeat(QUERY_LIMITS.languageLength + 1);

    expect(
      parseQuery(`lang=${encodeURIComponent(` Go ,,typescript,TypeScript,${tooLong},Go`)}`),
    ).toEqual(withFilters({ languages: ['Go', 'typescript'] }));
    expect(parseQuery(`lang=${many.join(',')}`).filters.languages).toEqual(many.slice(0, 20));
  });

  it('keeps known sources only, each once, in a fixed order (saved joins in Phase 3)', () => {
    expect(parseQuery('source=owned,saved,starred,owned').filters.sources).toEqual([
      'starred',
      'owned',
      'saved',
    ]);
    expect(parseQuery('source=everything').filters.sources).toEqual([]);
  });

  it('reads the tag filter: valid ids each once, at most 20, the mode and untagged', () => {
    const many = Array.from({ length: 30 }, (_, index) => `tag-${String(index)}`);

    expect(parseQuery('tags=t-1,bad%20id,t-2,t-1,&tagmode=all&untagged=1').filters).toMatchObject({
      tags: ['t-1', 't-2'],
      tagMode: 'all',
      untagged: true,
    });
    expect(parseQuery(`tags=${many.join(',')}`).filters.tags).toEqual(many.slice(0, 20));
    expect(parseQuery(`tags=${'x'.repeat(65)}`).filters.tags).toEqual([]);
    expect(parseQuery('tagmode=most&untagged=yes').filters).toMatchObject({
      tagMode: 'any',
      untagged: false,
    });
  });

  it('writes the tag filter after the Phase 2 parameters, and reads it back', () => {
    const query = withFilters({
      gone: 'any',
      tags: ['t-1', 't-2'],
      tagMode: 'all',
      untagged: true,
    });

    expect(serializeQuery(query)).toBe('gone=any&tags=t-1,t-2&tagmode=all&untagged=1');
    expect(parseQuery(serializeQuery(query))).toEqual(query);
    expect(serializeQuery(withFilters({ sources: ['saved'] }))).toBe('source=saved');
  });

  it('reads the folder, unsorted and owner filters of Phase 4', () => {
    expect(parseQuery('folder=f-1&unsorted=1&owner=Example-Org').filters).toMatchObject({
      folder: 'f-1',
      unsorted: true,
      owner: 'Example-Org',
    });
  });

  it('falls back for a bad folder id, unsorted value or owner login', () => {
    const bad = [
      `folder=${encodeURIComponent('bad id')}`,
      `folder=${'f'.repeat(65)}`,
      'unsorted=yes',
      `owner=${encodeURIComponent('a/b')}`,
      `owner=${'o'.repeat(101)}`,
      'owner=-leading',
    ];

    for (const params of bad) {
      expect(parseQuery(params)).toEqual(DEFAULT_QUERY);
    }
  });

  it('writes the Phase 4 filters after the Phase 3 ones, and reads them back', () => {
    const query = withFilters({ untagged: true, folder: 'f-1', unsorted: true, owner: 'org-1' });

    expect(serializeQuery(query)).toBe('untagged=1&folder=f-1&unsorted=1&owner=org-1');
    expect(parseQuery(serializeQuery(query))).toEqual(query);
    expect(formatHash('/', withFilters({ folder: 'f-2' }))).toBe('#/?folder=f-2');
  });

  it('never throws on malformed input', () => {
    const garbage = ['%', '%%%', '?&&==&', 'q=%E0%A4%A', '=x&=&q', 'lang=,,,', 'sort=&dir=&q='];

    garbage.forEach((input) => {
      expect(() => parseQuery(input)).not.toThrow();
    });
    expect(parseQuery('sort=&dir=&q=')).toEqual(DEFAULT_QUERY);
  });
});

describe('parseHash and formatHash', () => {
  it('splits the route from the query', () => {
    expect(parseHash('#/repos?q=cli&fork=exclude')).toEqual({
      route: '/repos',
      query: { ...withFilters({ fork: 'exclude' }), text: 'cli' },
    });
  });

  it('reads a hash without the leading #, and a route without a query', () => {
    expect(parseHash('/settings')).toEqual({ route: '/settings', query: DEFAULT_QUERY });
    expect(parseHash('#/capture')).toEqual({ route: '/capture', query: DEFAULT_QUERY });
  });

  it('uses the main route for an empty or invalid one', () => {
    expect(parseHash('')).toEqual({ route: DEFAULT_ROUTE, query: DEFAULT_QUERY });
    expect(parseHash('#')).toEqual({ route: DEFAULT_ROUTE, query: DEFAULT_QUERY });
    expect(parseHash('#?q=x').route).toBe(DEFAULT_ROUTE);
    expect(parseHash('#settings').route).toBe(DEFAULT_ROUTE);
    expect(parseHash('#/a b').route).toBe(DEFAULT_ROUTE);
    expect(parseHash(`#/${'r'.repeat(220)}`).route).toBe(DEFAULT_ROUTE);
    // The repository route carries dots and up to 146 characters (`/repo/<owner>/<name>`).
    expect(parseHash('#/repo/example-org/next.js').route).toBe('/repo/example-org/next.js');
  });

  it('keeps a question mark inside the query text', () => {
    expect(parseHash('#/?q=why%3F+now?').query.text).toBe('why? now?');
  });

  it('round-trips a route and a full query', () => {
    const hash = formatHash('/repos', FULL_QUERY);

    expect(hash.startsWith('#/repos?q=')).toBe(true);
    expect(parseHash(hash)).toEqual({ route: '/repos', query: FULL_QUERY });
  });

  it('writes the main route instead of an invalid one', () => {
    expect(formatHash('javascript:alert(1)', DEFAULT_QUERY)).toBe('#/');
    expect(formatHash('/repos', withFilters({ gone: 'only' }))).toBe('#/repos?gone=only');
  });
});
