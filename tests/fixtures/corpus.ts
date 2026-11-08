import type { GitHubRepoFields, Repo } from '../../src/shared/db/types';
import { sampleRepo } from './repos';

// Synthetic corpus data for the merge, sync and reconcile tests (owner `example-user` only).

/** The GitHub fields of a sample repository, without the sync bookkeeping of a `Repo`. */
export function repoFields(overrides: Partial<GitHubRepoFields> = {}): GitHubRepoFields {
  const repo = sampleRepo();
  return {
    id: repo.id,
    nodeId: repo.nodeId,
    fullName: repo.fullName,
    ownerLogin: repo.ownerLogin,
    htmlUrl: repo.htmlUrl,
    description: repo.description,
    topics: repo.topics,
    language: repo.language,
    stargazersCount: repo.stargazersCount,
    isFork: repo.isFork,
    isArchived: repo.isArchived,
    isPrivate: repo.isPrivate,
    createdAt: repo.createdAt,
    pushedAt: repo.pushedAt,
    ...overrides,
  };
}

/** A stored repository with id `id` and a matching synthetic name. */
export function storedRepo(id: number, overrides: Partial<Repo> = {}): Repo {
  return sampleRepo({
    id,
    nodeId: `R_example_${String(id)}`,
    fullName: `example-user/repo-${String(id)}`,
    htmlUrl: `https://github.com/example-user/repo-${String(id)}`,
    ...overrides,
  });
}

/** A REST repository object as `GET /user/repos` returns it (unknown keys included). */
export function restRepoJson(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    node_id: `R_example_${String(id)}`,
    name: `repo-${String(id)}`,
    full_name: `example-user/repo-${String(id)}`,
    private: false,
    owner: { login: 'example-user', id: 501, type: 'User' },
    html_url: `https://github.com/example-user/repo-${String(id)}`,
    description: `Synthetic repository ${String(id)}`,
    fork: false,
    archived: false,
    created_at: '2025-01-15T08:00:00Z',
    pushed_at: '2026-10-01T09:59:00Z',
    stargazers_count: id % 997,
    watchers_count: id % 997,
    language: 'TypeScript',
    topics: ['synthetic'],
    visibility: 'public',
    ...overrides,
  };
}

export const NEWEST_STAR = Date.parse('2026-11-01T00:00:00Z');
const STAR_STEP_MS = 60_000;

/** The `starred_at` of item `index` in a list built by `starredItemsJson` (newest first). */
export function starredAtOf(index: number, newest: number = NEWEST_STAR): string {
  return new Date(newest - index * STAR_STEP_MS).toISOString();
}

/** `count` star+json items, newest first, one minute apart, with ids from `firstId` up. */
export function starredItemsJson(
  count: number,
  options: { readonly firstId?: number; readonly newest?: number } = {},
) {
  const firstId = options.firstId ?? 1;
  return Array.from({ length: count }, (_, index) => ({
    starred_at: starredAtOf(index, options.newest),
    repo: restRepoJson(firstId + index),
  }));
}

/** Freezes a value and everything reachable from it, so a mutation throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child: unknown) => {
      deepFreeze(child);
    });
  }
  return value;
}
