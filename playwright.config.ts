import { defineConfig } from '@playwright/test';
import type { ExtensionOptions } from './tests/e2e/fixtures';

// T1.12, D6, A2: extensions load only in Chromium, through a persistent context that each test
// opens with the built extension (tests/e2e/fixtures.ts), so one worker runs them in order.
// `pnpm e2e` builds the Chrome extension first. In CI an HTML report is kept for failures.
// D64 (N12): the specs test the original look (fixtures.ts); chromium-new-look runs the grid's
// scroll again in the new look, with the new look's own specs.
export default defineConfig<ExtensionOptions>({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: process.env.CI !== undefined,
  timeout: 30_000,
  reporter: process.env.CI === undefined ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
      testIgnore: /new-look-.*\.spec\.ts/,
    },
    {
      name: 'chromium-new-look',
      use: { browserName: 'chromium', look: 'new' },
      testMatch: [/grid-scroll\.spec\.ts/, /new-look-.*\.spec\.ts/],
    },
  ],
});
