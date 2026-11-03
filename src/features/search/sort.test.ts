import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { Repo } from '@/shared/db/types';
import { toRepoView, type RepoView } from './repo-view';
import { DEFAULT_SORT, defaultDirection, sortRepos, type RepoSort } from './sort';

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

function order(views: readonly RepoView[], sort: RepoSort): readonly number[] {
  return sortRepos(views, sort).map((item) => item.id);
}

describe('defaults', () => {
  it('sorts by starred date, newest first, by default', () => {
    expect(DEFAULT_SORT).toEqual({ key: 'starred', direction: 'desc' });
  });

  it('starts names A to Z and every other key with the newest or largest first', () => {
    expect(defaultDirection('name')).toBe('asc');
    expect(defaultDirection('starred')).toBe('desc');
    expect(defaultDirection('pushed')).toBe('desc');
    expect(defaultDirection('stars')).toBe('desc');
  });
});

describe('sortRepos by starred date', () => {
  const views = [
    view({ id: 1, starredAt: '2026-10-01T00:00:00Z' }),
    view({ id: 2, starredAt: null, sources: { starred: false, owned: true } }),
    view({ id: 3, starredAt: '2026-10-30T12:00:00Z' }),
    view({ id: 4, starredAt: '2025-01-01T00:00:00Z' }),
    view({ id: 5, starredAt: null, sources: { starred: false, owned: true } }),
  ];

  it('puts the newest first, and repositories without a star date last', () => {
    expect(order(views, { key: 'starred', direction: 'desc' })).toEqual([3, 1, 4, 2, 5]);
  });

  it('puts the oldest first, and still the ones without a star date last', () => {
    expect(order(views, { key: 'starred', direction: 'asc' })).toEqual([4, 1, 3, 2, 5]);
  });

  it('compares instants, not text, so fractional seconds sort correctly', () => {
    const precise = [
      view({ id: 1, starredAt: '2026-10-01T00:00:00Z' }),
      view({ id: 2, starredAt: '2026-10-01T00:00:00.500Z' }),
    ];

    expect(order(precise, { key: 'starred', direction: 'desc' })).toEqual([2, 1]);
  });

  it('treats an unreadable date like a missing one', () => {
    const odd = [view({ id: 1, starredAt: 'not-a-date' }), view({ id: 2 })];

    expect(order(odd, { key: 'starred', direction: 'asc' })).toEqual([2, 1]);
  });
});

describe('sortRepos by last push', () => {
  const views = [
    view({ id: 1, pushedAt: '2026-01-01T00:00:00Z' }),
    view({ id: 2, pushedAt: null }),
    view({ id: 3, pushedAt: '2026-06-01T00:00:00Z' }),
  ];

  it('puts the latest push first and never-pushed repositories last', () => {
    expect(order(views, { key: 'pushed', direction: 'desc' })).toEqual([3, 1, 2]);
    expect(order(views, { key: 'pushed', direction: 'asc' })).toEqual([1, 3, 2]);
  });
});

describe('sortRepos by stars', () => {
  const views = [
    view({ id: 4, stargazersCount: 10 }),
    view({ id: 2, stargazersCount: 500 }),
    view({ id: 3, stargazersCount: 10 }),
    view({ id: 1, stargazersCount: 0 }),
  ];

  it('orders by count and breaks ties by id in both directions', () => {
    expect(order(views, { key: 'stars', direction: 'desc' })).toEqual([2, 3, 4, 1]);
    expect(order(views, { key: 'stars', direction: 'asc' })).toEqual([1, 3, 4, 2]);
  });
});

describe('sortRepos by name', () => {
  const views = [
    view({ id: 1, fullName: 'example-user/Zeta', ownerLogin: 'example-user' }),
    view({ id: 2, fullName: 'example-org/alpha', ownerLogin: 'example-org' }),
    view({ id: 3, fullName: 'example-user/Alpha', ownerLogin: 'example-user' }),
    view({ id: 4, fullName: 'Example-Org/beta', ownerLogin: 'Example-Org' }),
  ];

  it('orders by repository name without case, then by owner', () => {
    expect(order(views, { key: 'name', direction: 'asc' })).toEqual([2, 3, 4, 1]);
  });

  it('reverses the order for descending', () => {
    expect(order(views, { key: 'name', direction: 'desc' })).toEqual([1, 4, 3, 2]);
  });

  it('breaks a full tie by id', () => {
    const twins = [
      view({ id: 9, fullName: 'example-org/tool', ownerLogin: 'example-org' }),
      view({ id: 5, fullName: 'Example-Org/Tool', ownerLogin: 'Example-Org' }),
    ];

    expect(order(twins, { key: 'name', direction: 'asc' })).toEqual([5, 9]);
    expect(order(twins, { key: 'name', direction: 'desc' })).toEqual([5, 9]);
  });
});

describe('sortRepos and its input', () => {
  it('returns a new array and never changes frozen input', () => {
    const views = deepFreeze([view({ id: 2, stargazersCount: 1 }), view({ id: 1 })]);
    const before = structuredClone(views);

    const sorted = sortRepos(views, { key: 'stars', direction: 'asc' });
    const byName = sortRepos(views, { key: 'name', direction: 'asc' });

    expect(sorted).not.toBe(views);
    expect(byName).not.toBe(views);
    expect(sorted.map((item) => item.id)).toEqual([2, 1]);
    expect(views).toEqual(before);
  });

  it('sorts an empty list', () => {
    expect(sortRepos([], DEFAULT_SORT)).toEqual([]);
  });
});
