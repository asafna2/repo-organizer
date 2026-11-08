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

/** False when the tab closed between finding it and bringing it to the front. */
async function bringToFront(tab: DashboardTab): Promise<boolean> {
  try {
    await browser.tabs.update(tab.tabId, { active: true });
  } catch (error) {
    logger.debug('The dashboard tab closed before it came to the front.', {
      reason: reasonOf(error),
    });
    return false;
  }
  await browser.windows.update(tab.windowId, { focused: true });
  return true;
}

/** D11, D12: brings an open dashboard tab to the front, or opens a new one. */
export async function openDashboard(): Promise<void> {
  const url = browser.runtime.getURL(DASHBOARD_PATH);
  try {
    const existing = await findDashboardTab(url);
    if (existing === undefined || !(await bringToFront(existing))) {
      await browser.tabs.create({ url });
    }
  } catch (error) {
    logger.error('Could not open the dashboard tab.', { reason: reasonOf(error) });
  }
}
