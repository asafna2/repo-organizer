import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { openDashboard } from '@/shared/navigation/open-dashboard';

// D11, D12: until the popup arrives in P7, a click on the toolbar icon opens the dashboard tab,
// or brings it to the front when it is already open.
export default defineBackground(() => {
  browser.action.onClicked.addListener(() => {
    void openDashboard();
  });
});
