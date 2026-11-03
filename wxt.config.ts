import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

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
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // No popup until P7 (D12): the icon click reaches the background, which opens the dashboard.
    action: {
      default_title: '__MSG_actionTitle__',
    },
    ...(browser === 'firefox'
      ? { browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } } }
      : {}),
  }),
});
