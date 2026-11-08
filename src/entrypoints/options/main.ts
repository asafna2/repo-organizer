import { browser } from 'wxt/browser';
import { DASHBOARD_PATH } from '@/shared/navigation/open-dashboard';

// The options page only forwards to the dashboard, where every setting lives.
window.location.replace(browser.runtime.getURL(DASHBOARD_PATH));
