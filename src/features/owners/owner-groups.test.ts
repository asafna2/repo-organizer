import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import type { Repo } from '@/shared/db/types';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { OWNER_GROUPS_SHOWN, ownerGroups } from './owner-groups';

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const NO_SOURCE = { sources: { starred: false, owned: false }, starredAt: null } as const;

let nextId = 0;
function ownedBy(login: string, overrides: Partial<Repo> = {}): Repo {
  nextId += 1;
  return storedRepo(nextId, {
    ownerLogin: login,
    fullName: `${login}/repo-${String(nextId)}`,
    ...overrides,
  });
}

const saved = (repo: Repo) => ({
  repoId: repo.id,
  nodeId: null,
  fullName: repo.fullName,
  savedAt: META.updatedAt,
  importBatchId: null,
  ...META,
});

describe('owner-groups (FR-20, T4.20)', () => {
  it('counts the active repositories of each owner from all three sources, gone ones left out', () => {
    const savedOnly = ownedBy('example-org', NO_SOURCE);
    const repos = [
      ownedBy('example-org'),
      ownedBy('example-org', { sources: { starred: false, owned: true }, starredAt: null }),
      savedOnly,
      ownedBy('example-org', { status: 'gone', goneAt: META.updatedAt }),
      ownedBy('example-org', NO_SOURCE),
      ownedBy('example-user', { sources: { starred: false, owned: true }, starredAt: null }),
    ];
    const views = buildRepoViews(repos, indexUserData({ savedRepos: [saved(savedOnly)] }));

    expect(ownerGroups(views)).toEqual({
      shown: [
        { login: 'example-org', count: 3 },
        { login: 'example-user', count: 1 },
      ],
      more: [],
    });
  });

  it('puts the largest first, breaks ties by name without case, and joins spellings of one login', () => {
    const views = buildRepoViews([
      ownedBy('beta'),
      ownedBy('alpha'),
      ownedBy('Alpha'),
      ownedBy('gamma'),
      ownedBy('gamma'),
      ownedBy('Delta'),
    ]);

    expect(ownerGroups(views).shown).toEqual([
      { login: 'Alpha', count: 2 },
      { login: 'gamma', count: 2 },
      { login: 'beta', count: 1 },
      { login: 'Delta', count: 1 },
    ]);
  });

  it('shows the first 8 and keeps the rest for "More"', () => {
    const logins = Array.from(
      { length: 11 },
      (_, index) => `org-${String(index).padStart(2, '0')}`,
    );
    const views = buildRepoViews(
      logins.flatMap((login, index) => Array.from({ length: 20 - index }, () => ownedBy(login))),
    );

    const groups = ownerGroups(views);

    expect(OWNER_GROUPS_SHOWN).toBe(8);
    expect(groups.shown.map((group) => group.login)).toEqual(logins.slice(0, 8));
    expect(groups.more.map((group) => [group.login, group.count])).toEqual([
      ['org-08', 12],
      ['org-09', 11],
      ['org-10', 10],
    ]);
    expect(ownerGroups(views, 2).shown).toHaveLength(2);
    expect(ownerGroups([])).toEqual({ shown: [], more: [] });
  });
});
