import { browser } from 'wxt/browser';
import { logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';
import { freshRoute, visitOf } from './visit';

export const DASHBOARD_PATH = '/dashboard.html';

interface DashboardTab {
  readonly tabId: number;
  readonly windowId: number;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

/** The dashboard with any hash or query, for example a route like `#/repos`. */
function isDashboard(documentUrl: string | undefined, dashboardUrl: string): boolean {
  return documentUrl !== undefined && documentUrl.split(/[?#]/)[0] === dashboardUrl;
}

// runtime.getContexts lists the extension's own open pages without the tabs permission
// (Chrome 116 and later). Where it is missing or fails, a new tab opens instead.
async function findDashboardTab(dashboardUrl: string): Promise<DashboardTab | undefined> {
  try {
    const contexts = await browser.runtime.getContexts({ contextTypes: ['TAB'] });
    const match = contexts.find(
      (context) => context.tabId >= 0 && isDashboard(context.documentUrl, dashboardUrl),
    );
    return match === undefined ? undefined : { tabId: match.tabId, windowId: match.windowId };
  } catch (error) {
    logger.debug('Could not list the open extension tabs.', { reason: reasonOf(error) });
    return undefined;
  }
}

/** A route of the dashboard, such as `#/due` (P5). */
export type DashboardRoute = `#/${string}`;

/**
 * False when the tab closed between finding it and bringing it to the front. With `url` (a
 * route), the tab also moves to it.
 */
async function bringToFront(tab: DashboardTab, url: string | null): Promise<boolean> {
  try {
    await browser.tabs.update(tab.tabId, url === null ? { active: true } : { active: true, url });
  } catch (error) {
    logger.debug('The dashboard tab closed before it came to the front.', {
      reason: reasonOf(error),
    });
    return false;
  }
  await browser.windows.update(tab.windowId, { focused: true });
  return true;
}

/**
 * Code review M5, L-C: the repository and capture routes read themselves again on a fresh visit
 * mark, so a dashboard tab already on them opens the details again or reads the new capture.
 * The mark is added here only, so every way of opening them has it. Try-out 2026-11-12: a
 * repository route with the "just saved" mark (saved-mark.ts) gets one too; one that has a visit
 * mark already keeps it.
 */
function withVisitMark(route: DashboardRoute, clock: Clock): DashboardRoute {
  const rereads = route === '#/capture' || (route.startsWith('#/repo/') && visitOf(route) === null);
  return rereads ? freshRoute(route, clock.now()) : route;
}

/**
 * D11, D12: brings an open dashboard tab to the front, or opens a new one. With a route (P5: a
 * click on a reminder opens `#/due`), the open tab moves to that route as well.
 */
export async function openDashboard(
  route?: DashboardRoute,
  clock: Clock = systemClock,
): Promise<void> {
  const dashboardUrl = browser.runtime.getURL(DASHBOARD_PATH);
  const routeUrl = route === undefined ? null : `${dashboardUrl}${withVisitMark(route, clock)}`;
  try {
    const existing = await findDashboardTab(dashboardUrl);
    if (existing === undefined || !(await bringToFront(existing, routeUrl))) {
      await browser.tabs.create({ url: routeUrl ?? dashboardUrl });
    }
  } catch (error) {
    logger.error('Could not open the dashboard tab.', { reason: reasonOf(error) });
  }
}
