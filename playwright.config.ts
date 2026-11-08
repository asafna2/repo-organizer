import { defineConfig } from '@playwright/test';

// T1.12, D6, A2: extensions load only in Chromium, through a persistent context that each test
// opens with the built extension (tests/e2e/fixtures.ts), so one worker runs them in order.
// `pnpm e2e` builds the Chrome extension first. In CI an HTML report is kept for failures.
export default defineConfig({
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
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
