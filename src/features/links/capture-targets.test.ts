import { describe, expect, it, vi } from 'vitest';
import type { RepoView } from '@/features/search/repo-view';
import {
  CAPTURE_REPO_LIMIT,
  captureRepoOptions,
  libraryReposOf,
  pageRepoIdOf,
  rankLibrary,
  repoOptionsFrom,
} from './capture-targets';

// T7.17 (FR-17): what the capture form offers as destinations. Only repositories of the library
// (active, and starred, owned or saved), searched by `owner/name`; with no text, the newest
// starred or saved first. A captured github.com page of a library repository picks it at once.

function view(id: number, fullName: string, fields: Partial<RepoView> = {}): RepoView {
  const [owner = '', name = ''] = fullName.split('/');
  return {
    id,
    fullName,
    name,
    ownerLogin: owner,
    status: 'active',
    sources: { starred: true, owned: false, saved: false },
    starredAt: null,
    savedAt: null,
    ...fields,
  } as RepoView;
}

const STARRED_OLD = view(1, 'example-org/atlas', { starredAt: '2026-01-01T00:00:00.000Z' });
const SAVED_NEW = view(2, 'example-org/beacon', {
  sources: { starred: false, owned: false, saved: true },
  savedAt: '2026-10-01T00:00:00.000Z',
});
const STARRED_NEW = view(3, 'example-user/Compass', { starredAt: '2026-06-01T00:00:00.000Z' });
const GONE = view(4, 'example-org/gone-one', { status: 'gone' });
const UNSOURCED = view(5, 'example-org/loose', {
  sources: { starred: false, owned: false, saved: false },
});

const ALL = [STARRED_OLD, SAVED_NEW, STARRED_NEW, GONE, UNSOURCED];

describe('libraryReposOf', () => {
  it('keeps only the active repositories that are starred, owned or saved', () => {
    expect(libraryReposOf(ALL).map((repo) => repo.id)).toEqual([1, 2, 3]);
  });
});

describe('captureRepoOptions', () => {
  it('lists the newest starred or saved first when there is no text', () => {
    expect(captureRepoOptions(libraryReposOf(ALL), '').map((repo) => repo.id)).toEqual([2, 3, 1]);
  });

  it('finds repositories by any part of owner/name, ignoring case and spaces around', () => {
    const library = libraryReposOf(ALL);

    expect(captureRepoOptions(library, '  COMPASS ').map((repo) => repo.id)).toEqual([3]);
    expect(captureRepoOptions(library, 'example-org/').map((repo) => repo.id)).toEqual([2, 1]);
    expect(captureRepoOptions(library, 'nothing-like-it')).toEqual([]);
  });

  it(`shows at most ${String(CAPTURE_REPO_LIMIT)} repositories`, () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      view(100 + index, `example-org/tool-${String(index)}`),
    );

    expect(captureRepoOptions(many, 'tool')).toHaveLength(CAPTURE_REPO_LIMIT);
  });
});

describe('pageRepoIdOf', () => {
  const library = libraryReposOf(ALL);

  it('finds the library repository of a github.com page, also on its sub-pages', () => {
    expect(pageRepoIdOf('https://github.com/example-user/compass', library)).toBe(3);
    expect(pageRepoIdOf('https://github.com/example-org/atlas/issues/12', library)).toBe(1);
  });

  it('gives null for other sites, other repositories and pages that are not repositories', () => {
    expect(pageRepoIdOf('https://gitlab.com/example-org/atlas', library)).toBeNull();
    expect(pageRepoIdOf('https://github.com/example-org/unknown', library)).toBeNull();
    expect(pageRepoIdOf('https://github.com/example-org', library)).toBeNull();
    expect(pageRepoIdOf('not a url', library)).toBeNull();
  });

  // Try-out 2026-11-12: GitHub's own pages (/settings, /orgs, ...) never name a repository.
  it('never takes a page of GitHub itself for a repository', () => {
    const odd = [view(9, 'settings/profile'), view(10, 'orgs/example-org')];

    expect(pageRepoIdOf('https://github.com/settings/profile', odd)).toBeNull();
    expect(pageRepoIdOf('https://github.com/orgs/example-org/people', odd)).toBeNull();
  });
});

// UI review L11: with ten thousand repositories the popup sorted the whole library, parsing dates
// inside the comparator, on every keystroke. The library is ranked once (each date parsed once,
// the form keeps the ranking while the library stays), and a keystroke only filters that ranking.
describe('rankLibrary and repoOptionsFrom', () => {
  it('parses each date once when ranking, and none when a query filters the ranking', () => {
    const library = Array.from({ length: 40 }, (_, index) =>
      view(100 + index, `example-org/repo-${String(index)}`, {
        starredAt: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
      }),
    );
    const expected = captureRepoOptions(library, 'repo-1');
    const parse = vi.spyOn(Date, 'parse');

    const ranked = rankLibrary(library);
    expect(parse).toHaveBeenCalledTimes(library.length);
    parse.mockClear();

    expect(repoOptionsFrom(ranked, 'repo-1')).toEqual(expected);
    expect(repoOptionsFrom(ranked, '')).toHaveLength(CAPTURE_REPO_LIMIT);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });
});
