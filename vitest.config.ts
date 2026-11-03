import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// D5, D7: unit and integration tests next to the code; E2E lives in tests/e2e (Playwright).
export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    setupFiles: ['tests/setup/vitest.setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
          exclude: ['tests/e2e/**'],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx', 'tests/**/*.test.tsx'],
          exclude: ['tests/e2e/**'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // D7: entrypoints are excluded here and covered by E2E instead.
      include: ['src/features/**', 'src/shared/**'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts'],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 80,
      },
    },
  },
});
