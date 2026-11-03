import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Firefox requires an add-on ID for Manifest V3 (web-ext lint: ADDON_ID_REQUIRED). The PRD planned
// this for P10 (3.9); it moved to P1 so the Firefox build passes web-ext lint in CI.
const FIREFOX_ADDON_ID = 'repo-organizer@example.invalid';

// D54, PRD 3.10: fonts ship in the package and load from the extension only; scripts/check-build.ts
// checks this exact string in every build. During `wxt` (serve) the dev server also serves the
// fonts: WXT adds its origin to script-src by itself, but not to font-src.
const EXTENSION_PAGES_CSP = "script-src 'self'; object-src 'self'; font-src 'self'";
const DEV_EXTENSION_PAGES_CSP = `${EXTENSION_PAGES_CSP} http://localhost:*`;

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
