// The README screenshots: `pnpm screenshots` builds the e2e mode and runs tests/screenshots against
// the local mock server, in English and the new look, writing docs/screenshots/*.png. Not part of
// `pnpm e2e` or CI: run it by hand when the interface changes.
import { defineConfig } from '@playwright/test';
import type { ExtensionOptions } from './tests/e2e/fixtures';

export default defineConfig<ExtensionOptions>({
  testDir: 'tests/screenshots',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: 'list',
  projects: [{ name: 'screenshots', use: { browserName: 'chromium', look: 'new' } }],
});
