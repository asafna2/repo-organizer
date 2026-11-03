import type { RepoView } from './repo-view';

export const SORT_KEYS = ['starred', 'pushed', 'name', 'stars'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_DIRECTIONS = ['asc', 'desc'] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

export interface RepoSort {
  readonly key: SortKey;
  readonly direction: SortDirection;
}

export const DEFAULT_SORT: RepoSort = { key: 'starred', direction: 'desc' };

export function defaultDirection(key: SortKey): SortDirection {
  throw new Error(`not implemented: ${typeof key}`);
}

export function sortRepos(views: readonly RepoView[], sort: RepoSort): readonly RepoView[] {
  throw new Error(`not implemented: ${typeof views} ${typeof sort}`);
}
