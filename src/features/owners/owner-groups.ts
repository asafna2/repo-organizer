// Automatic groups by owner (FR-20, D48, T4.20): the "Organizations" part of the sidebar lists
// every owner (organizations and users, the user included) with the number of its active
// repositories from all three sources, largest first and, on a tie, by name without case. The
// first 8 are shown and the rest go under "More". Nothing is stored: the groups come from
// `ownerLogin` on each view. Logins are compared without case, as GitHub does; the shown
// spelling is the smallest one, so it does not depend on the order of the views.
import type { RepoView } from '@/features/search/repo-view';

/** D48: the sidebar shows the 8 largest owners, and the rest under "More". */
export const OWNER_GROUPS_SHOWN = 8;

export interface OwnerGroup {
  readonly login: string;
  readonly count: number;
}

export interface OwnerGroups {
  /** The largest groups, at most `shown` of them. */
  readonly shown: readonly OwnerGroup[];
  /** The other groups, in the same order. */
  readonly more: readonly OwnerGroup[];
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Counted: active and held by at least one source (starred, owned or saved). */
function counts(view: RepoView): boolean {
  const { starred, owned, saved } = view.sources;
  return view.status === 'active' && (starred || owned || saved);
}

/** The owners of the views, largest first; the first `shown` (8 by default) and the rest. */
export function ownerGroups(
  views: readonly RepoView[],
  shown: number = OWNER_GROUPS_SHOWN,
): OwnerGroups {
  const byOwner = Map.groupBy(
    views.filter(counts).map((view) => view.ownerLogin),
    (login) => login.toLowerCase(),
  );
  const groups = [...byOwner]
    .map(([key, logins]) => ({
      key,
      login: logins.reduce((smallest, login) => (login < smallest ? login : smallest)),
      count: logins.length,
    }))
    .toSorted(
      (a, b) => b.count - a.count || compareText(a.key, b.key) || compareText(a.login, b.login),
    )
    .map(({ login, count }) => ({ login, count }));
  return { shown: groups.slice(0, shown), more: groups.slice(shown) };
}
