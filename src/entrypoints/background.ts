import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

const DASHBOARD_PATH = '/dashboard.html';

// D11, D12: until the popup arrives in P7, a click on the toolbar icon opens the dashboard tab.
export default defineBackground(() => {
  browser.action.onClicked.addListener(() => {
    void browser.tabs.create({ url: browser.runtime.getURL(DASHBOARD_PATH) });
  });
});
