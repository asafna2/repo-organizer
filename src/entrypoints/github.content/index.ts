import { defineContentScript } from 'wxt/utils/define-content-script';
import { startInjection } from '@/features/inject/inject-router';

// The one content script on github.com (PRD 3.1, D26, T7.10). It never imports auth code (an
// ESLint rule, an import-closure test and a build check enforce it) and talks only to the
// background. Phase 7's logic half routes each page to its surface; the visible UI (Shadow root,
// badges, panel, toolbar) comes with the UI half, so nothing is mounted yet.
export default defineContentScript({
  matches: ['https://github.com/*'],
  // Security review L7: never on a page that shows a new token or takes a password or a second
  // factor (two-factor lives under /sessions and /settings). A soft navigation from another page
  // keeps a running script (A18); it shows nothing there, since those pages have no surface.
  excludeMatches: [
    'https://github.com/settings/*',
    'https://github.com/login*',
    'https://github.com/session',
    'https://github.com/sessions/*',
    'https://github.com/password_reset*',
  ],
  main() {
    startInjection();
  },
});
