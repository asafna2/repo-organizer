import { browser } from 'wxt/browser';
import { logger } from '@/shared/logger';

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
 * D11, D12: brings an open dashboard tab to the front, or opens a new one. With a route (P5: a
 * click on a reminder opens `#/due`), the open tab moves to that route as well.
 */
export async function openDashboard(route?: DashboardRoute): Promise<void> {
  const dashboardUrl = browser.runtime.getURL(DASHBOARD_PATH);
  const url = route === undefined ? dashboardUrl : `${dashboardUrl}${route}`;
  try {
    const existing = await findDashboardTab(dashboardUrl);
    if (existing === undefined) {
      await browser.tabs.create({ url });
      return;
    }
    await browser.tabs.update(
      existing.tabId,
      route === undefined ? { active: true } : { active: true, url },
    );
    await browser.windows.update(existing.windowId, { focused: true });
  } catch (error) {
    logger.error('Could not open the dashboard tab.', { reason: reasonOf(error) });
  }
}
