import { browser } from 'wxt/browser';

// The options page only forwards to the dashboard, where every setting lives.
window.location.replace(browser.runtime.getURL('/dashboard.html'));
