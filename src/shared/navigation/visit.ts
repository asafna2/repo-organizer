// Code review M5: a visit mark on a dashboard route, `#/capture?at=<now>`. An open dashboard tab
// moves to a route with `tabs.update`, and when it already shows that very URL nothing happens (a
// same-URL fragment navigation fires no hashchange), so a second capture or a second "Edit in
// dashboard" would show nothing new. A fresh mark makes a new hash every time. The dashboard
// reads the mark to read the route again (the capture page mounts anew, the details of the
// repository open again); the query parser ignores it, and any change of the query drops it.
import type { DashboardRoute } from './open-dashboard';

/** The query parameter of the mark. */
export const VISIT_PARAM = 'at';

// Epoch milliseconds, with room to spare and nothing else.
const VISIT = /^\d{1,16}$/u;

/**
 * The route with a fresh visit mark, the moment `now`. A route with parameters already (the
 * "just saved" mark of saved-mark.ts) takes it after them; code review L6: a mark it has, even a
 * broken one, takes the new value in its place, so a route never carries two.
 */
export function freshRoute(route: DashboardRoute, now: number): DashboardRoute {
  const start = route.indexOf('?');
  const path = start === -1 ? route : route.slice(0, start);
  // A new list of this route's parameters: `set` replaces the first mark and drops any other.
  const params = new URLSearchParams(start === -1 ? '' : route.slice(start + 1));
  params.set(VISIT_PARAM, String(Math.trunc(now)));
  return `${path}?${params.toString()}` as DashboardRoute;
}

/**
 * Whether the mark `mark` came after `than` (both from visitOf, so digits only); any mark comes
 * after none. Code review M-A, M-B: Back and Forward bring an older mark again, which is no new
 * visit. Compared as integers, since sixteen digits pass what a double holds exactly.
 */
export function isLaterVisit(mark: string, than: string | null): boolean {
  return than === null || BigInt(mark) > BigInt(than);
}

/** Whether `value` is a visit mark: a plain number of at most sixteen digits. */
export function isVisitMark(value: string): boolean {
  return VISIT.test(value);
}

/** The visit mark of a dashboard hash, or null without a valid one. */
export function visitOf(hash: string): string | null {
  const mark = hash.indexOf('?');
  if (mark === -1) {
    return null;
  }
  const value = new URLSearchParams(hash.slice(mark + 1)).get(VISIT_PARAM);
  return value !== null && isVisitMark(value) ? value : null;
}
