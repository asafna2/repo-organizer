import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { logger } from '@/shared/logger';

const DASHBOARD_PATH = '/dashboard.html';

async function openDashboard(): Promise<void> {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL(DASHBOARD_PATH) });
  } catch (error) {
    logger.error('Could not open the dashboard tab.', {
      reason: error instanceof Error ? error.message : 'unknown',
    });
  }
}

// D11, D12: until the popup arrives in P7, a click on the toolbar icon opens the dashboard tab.
export default defineBackground(() => {
  browser.action.onClicked.addListener(() => {
    void openDashboard();
  });
});
