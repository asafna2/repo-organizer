// Code review M5: a visit mark on a dashboard route, `#/capture?at=<now>`. Scaffold.
import type { DashboardRoute } from './open-dashboard';

/** The query parameter of the mark. */
export const VISIT_PARAM = 'at';

/** The route with a fresh visit mark. */
export function freshRoute(...[route]: readonly [DashboardRoute, number]): DashboardRoute {
  return route;
}

/** The visit mark of a dashboard hash, or null without a valid one. */
export function visitOf(hash: string): string | null {
  return hash === '' ? null : null;
}
