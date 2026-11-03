import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Firefox requires an add-on ID for Manifest V3 (web-ext lint: ADDON_ID_REQUIRED). The PRD planned
// this for P10 (3.9); it moved to P1 so the Firefox build passes web-ext lint in CI.
const FIREFOX_ADDON_ID = 'repo-organizer@example.invalid';

// D54, PRD 3.10: extension pages load scripts, styles, images and fonts from the extension only,
// connect only to the extension and the GitHub API (P2: REST; later GraphQL and Gists), with no
// <base> and no form submissions. The MV3 extension_pages CSP also governs the service worker.
// scripts/manifest-expectations.ts pins this exact string, and `pnpm check:build` compares it
// with every build.
const GITHUB_API_ORIGIN = 'https://api.github.com';
const CSP_BASE =
  "default-src 'self'; script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'";
const EXTENSION_PAGES_CSP = `${CSP_BASE}; connect-src 'self' ${GITHUB_API_ORIGIN}; font-src 'self'`;
// During `wxt` (serve) the pages also load from the dev server. WXT adds its origin to script-src
// by itself, but not to font-src (the fonts), style-src (Vite injects the CSS as <style>
// elements) or connect-src (the HMR socket). Each directive appears once, because a repeated
// directive is ignored by the browser. Builds never ship this.
const DEV_EXTENSION_PAGES_CSP =
  `${CSP_BASE}; connect-src 'self' ${GITHUB_API_ORIGIN} http://localhost:* ws://localhost:*; ` +
  "style-src 'self' 'unsafe-inline'; font-src 'self' http://localhost:*";

// PRD 3.9 and D1: one code base for Chrome, Edge and Firefox, Manifest V3 everywhere (A24).
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifestVersion: 3,
  // Explicit imports only: every module states where `browser` and `define*` come from.
  imports: false,
  manifest: ({ browser, command }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // PRD 3.9, P2: storage.local (settings, token, progress), IndexedDB quota headroom (A14) and
    // alarms (sync, resume). The only host is the GitHub API: REST now, GraphQL and Gists later.
    permissions: ['storage', 'unlimitedStorage', 'alarms'],
    host_permissions: ['https://api.github.com/*'],
    // No popup until P7 (D12): the icon click reaches the background, which opens the dashboard.
    action: {
      default_title: '__MSG_actionTitle__',
    },
    content_security_policy: {
      extension_pages: command === 'serve' ? DEV_EXTENSION_PAGES_CSP : EXTENSION_PAGES_CSP,
    },
    ...(browser === 'firefox'
      ? { browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } } }
      : {}),
  }),
});
