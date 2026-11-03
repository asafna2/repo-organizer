// T1.12: Playwright fixtures that load the built Chrome extension and expose its id. Use `test`
// and `expect` from this file in every spec:
//   test('...', async ({ page, extensionId }) => {
//     await page.goto(`chrome-extension://${extensionId}/dashboard.html`);
//   });
// T2.17, security review M1: `pnpm e2e` builds the e2e mode into .output-e2e/chrome-mv3, pointed at
// the local mock server (mock-github-server.ts); the release .output/ is never loaded here.
import { chromium, test as base, type BrowserContext } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export const EXTENSION_PATH = fileURLToPath(
  new URL('../../.output-e2e/chrome-mv3', import.meta.url),
);

interface ExtensionFixtures {
  readonly context: BrowserContext;
  readonly extensionId: string;
}

export const test = base.extend<ExtensionFixtures>({
  // A2: Chromium loads extensions only in a persistent context, and only the full Chromium build
  // (channel "chromium", new headless mode) can do it headless; the headless shell cannot.
  context: async ({ browserName }, provide) => {
    if (browserName !== 'chromium') {
      throw new Error('Extensions load only in Chromium (A2).');
    }
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    });
    await provide(context);
    await context.close();
  },
  // The background service worker runs at chrome-extension://<id>/background.js. The wait starts
  // before the list is read, so a worker that registers in between is not missed; when the worker
  // is already listed, the wait is dropped (it rejects once the context closes).
  extensionId: async ({ context }, provide) => {
    const registration = context.waitForEvent('serviceworker');
    registration.catch(() => undefined);
    const worker = context.serviceWorkers()[0] ?? (await registration);
    await provide(new URL(worker.url()).host);
  },
});

export const expect = test.expect;

export function extensionPage(extensionId: string, path: string): string {
  return `chrome-extension://${extensionId}${path}`;
}
