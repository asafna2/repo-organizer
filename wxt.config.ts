import tailwindcss from '@tailwindcss/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'wxt';
import {
  assertE2eOutput,
  assertNoE2eZip,
  e2eConnectOrigin,
  extensionPagesCsp,
} from './scripts/build-mode.ts';

// Firefox requires an add-on ID for Manifest V3 (web-ext lint: ADDON_ID_REQUIRED). The PRD planned
// this for P10 (3.9); it moved to P1 so the Firefox build passes web-ext lint in CI.
const FIREFOX_ADDON_ID = 'repo-organizer@example.invalid';

// PRD 3.9 and D1: one code base for Chrome, Edge and Firefox, Manifest V3 everywhere (A24).
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifestVersion: 3,
  // Explicit imports only: every module states where `browser` and `define*` come from.
  imports: false,
  // Review L1: an e2e build (`--mode e2e`, from any command) writes only to .output-e2e and is
  // never zipped, since it carries the mock API base and CSP.
  hooks: {
    'config:resolved': (wxt) => {
      assertE2eOutput(wxt.config.mode, wxt.config.outBaseDir);
    },
    'zip:start': (wxt) => {
      assertNoE2eZip(wxt.config.mode);
    },
  },
  manifest: ({ browser, command, mode }) => {
    // Security review M1, T2.17: only `pnpm e2e` (mode e2e, its own output directory) may point
    // the API at the local mock server; any other build that sets the variable fails here.
    const mockOrigin = e2eConnectOrigin(
      mode,
      command,
      loadEnv(mode, process.cwd(), 'WXT_').WXT_GITHUB_API_BASE,
    );
    return {
      name: '__MSG_extName__',
      description: '__MSG_extDescription__',
      default_locale: 'en',
      // PRD 3.9, P2: storage.local (settings, token, progress), IndexedDB quota headroom (A14)
      // and alarms (sync, resume). The only host is the GitHub API: REST now, GraphQL and Gists
      // later. P7 (FR-17, D12, D40): activeTab and contextMenus to save the tab the user clicks
      // on as a link; never tabs, and no new host, since link targets are never fetched.
      permissions: ['storage', 'unlimitedStorage', 'alarms', 'activeTab', 'contextMenus'],
      // D62: the e2e build has the local mock as a host too, so it reads the headers CORS hides
      // (the token's expiry) as a release build does on api.github.com.
      host_permissions: [
        'https://api.github.com/*',
        ...(mockOrigin === null ? [] : [`${mockOrigin}/*`]),
      ],
      // PRD 3.6, A26, P5: the reminders ask for notifications only when the user turns them on;
      // without it the due count shows on the badge alone.
      optional_permissions: ['notifications'],
      // D12 (T7.17): WXT adds default_popup from src/entrypoints/popup; the icon opens the popup.
      action: {
        default_title: '__MSG_actionTitle__',
      },
      // scripts/build-mode.ts; scripts/manifest-expectations.ts pins the release value.
      content_security_policy: {
        extension_pages: extensionPagesCsp(command, mockOrigin),
      },
      ...(browser === 'firefox'
        ? { browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } } }
        : {}),
    };
  },
});
