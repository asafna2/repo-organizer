import { defineConfig } from 'wxt';

// PRD 3.9 and D1: one code base for Chrome, Edge and Firefox, Manifest V3 everywhere (A24).
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  // Explicit imports only: every module states where `browser` and `define*` come from.
  imports: false,
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // No popup until P7 (D12): the icon click reaches the background, which opens the dashboard.
    action: {
      default_title: '__MSG_actionTitle__',
    },
  },
});
