import { defineContentScript } from 'wxt/utils/define-content-script';
import { createInjectionApp } from '@/features/inject/injection-app';
import { startInjection } from '@/features/inject/inject-router';

// The one content script on github.com (PRD 3.1, D26, T7.10). It never imports auth code (an
// ESLint rule, an import-closure test and a build check enforce it) and talks only to the
// background. It asks for the injection's context first (the token's login tells the viewer's own
// tabs apart), then routes every page of the tab to its surface: badges on the stars and
// repositories tabs, the panel of a repository page, the toolbar of an owner page (T7.08), each
// in a closed shadow root with the quiet styles (T7.27). A background that does not answer
// leaves the page as it is.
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
  // Security review L-1: no window.postMessage of WXT's start, which names the extension's id to
  // every script of the page. main() takes no WXT context, so ending it changes nothing.
  noScriptStartedPostMessage: true,
  async main() {
    const app = await createInjectionApp();
    if (app !== null) {
      startInjection({ handlers: app.handlers, viewerLogin: app.viewerLogin, stale: app.stale });
    }
  },
});
