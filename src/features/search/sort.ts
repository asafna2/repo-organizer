// The sorts of FR-09: by starred date, by last push, by name and by star count (Phase 2), and by
// follow-up date (Phase 5: the fire time, so a snooze moves the item). A repository without the
// value (an owned repository has no starred date, an empty one has no push, most have no
// follow-up) goes last in both directions, and a tie falls back to the id, so the order is stable
// and the same on every device.
import type { RepoView } from './repo-view';

export const SORT_KEYS = ['starred', 'pushed', 'name', 'stars', 'due'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_DIRECTIONS = ['asc', 'desc'] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

export interface RepoSort {
  readonly key: SortKey;
  readonly direction: SortDirection;
}

export const DEFAULT_SORT: RepoSort = { key: 'starred', direction: 'desc' };

type NumericKey = Exclude<SortKey, 'name'>;

/** The direction a key starts in: A to Z, soonest follow-up first, else newest or most first. */
export function defaultDirection(key: SortKey): SortDirection {
  return key === 'name' || key === 'due' ? 'asc' : 'desc';
}

function timeOf(iso: string | null): number | null {
  if (iso === null) {
    return null;
  }
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
}

function numericValue(view: RepoView, key: NumericKey): number | null {
  if (key === 'stars') {
    return view.stargazersCount;
  }
  if (key === 'due') {
    return view.followUpAt;
  }
  return timeOf(key === 'starred' ? view.starredAt : view.pushedAt);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Missing values last in both directions; `sign` is 1 for ascending and -1 for descending. */
function compareNumbers(a: number | null, b: number | null, sign: number): number {
  if (a === null || b === null) {
    return a === b ? 0 : a === null ? 1 : -1;
  }
  return (a - b) * sign;
}

function compareNames(a: RepoView, b: RepoView): number {
  return (
    compareText(a.nameKey, b.nameKey) ||
    compareText(a.ownerLogin.toLowerCase(), b.ownerLogin.toLowerCase())
  );
}

/** The views in the requested order, as a new array; the input is never changed. */
export function sortRepos(views: readonly RepoView[], sort: RepoSort): readonly RepoView[] {
  const sign = sort.direction === 'asc' ? 1 : -1;
  const { key } = sort;
  if (key === 'name') {
    return views.toSorted((a, b) => compareNames(a, b) * sign || a.id - b.id);
  }
  // Each value is computed once (dates are parsed once), not on every comparison.
  return views
    .map((view) => ({ view, value: numericValue(view, key) }))
    .toSorted((a, b) => compareNumbers(a.value, b.value, sign) || a.view.id - b.view.id)
    .map(({ view }) => view);
}
