import { defineContentScript } from 'wxt/utils/define-content-script';
import { startInjection } from '@/features/inject/inject-router';

// The one content script on github.com (PRD 3.1, D26, T7.10). It never imports auth code (an
// ESLint rule and a build check enforce it) and talks only to the background. Phase 7's logic
// half routes each page to its surface; the visible UI (Shadow root, badges, panel, toolbar)
// comes with the UI half, so nothing is mounted yet.
export default defineContentScript({
  matches: ['https://github.com/*'],
  main() {
    startInjection();
  },
});
