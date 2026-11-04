import { describe, expect, it } from 'vitest';
import type { RepoView } from '@/features/search/repo-view';
import {
  CAPTURE_REPO_LIMIT,
  captureRepoOptions,
  libraryReposOf,
  pageRepoIdOf,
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
});
