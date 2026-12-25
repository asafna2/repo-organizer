// T1.12: Playwright fixtures that load the built Chrome extension and expose its id. Use `test`
// and `expect` from this file in every spec:
//   test('...', async ({ page, extensionId }) => {
//     await page.goto(`chrome-extension://${extensionId}/dashboard.html`);
//   });
// T2.17, security review M1: `pnpm e2e` builds the e2e mode into .output-e2e/chrome-mv3, pointed at
// the local mock server (mock-github-server.ts); the release .output/ is never loaded here.
import { chromium, test as base, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { Look } from '../../src/shared/ui/look/look';

export const EXTENSION_PATH = fileURLToPath(
  new URL('../../.output-e2e/chrome-mv3', import.meta.url),
);

/** What a Playwright project or a spec may set with `use`. */
export interface ExtensionOptions {
  /**
   * D64 (N12): the look the extension's pages open in. The specs were written for the original
   * look, so it is the default here and is stored in settings.v1 before any page opens. With
   * 'new' the profile stays fresh, and a fresh profile opens in the new look.
   */
  readonly look: Look;
}

interface ExtensionFixtures {
  readonly context: BrowserContext;
  readonly extensionId: string;
}

interface StorageScope {
  readonly chrome: {
    readonly storage: { readonly local: { readonly set: (items: object) => Promise<void> } };
  };
}

// The background service worker runs at chrome-extension://<id>/background.js. The wait starts
// before the list is read, so a worker that registers in between is not missed; when the worker
// is already listed, the wait is dropped (it rejects once the context closes).
async function serviceWorker(context: BrowserContext): Promise<Worker> {
  const registration = context.waitForEvent('serviceworker');
  registration.catch(() => undefined);
  return context.serviceWorkers()[0] ?? (await registration);
}

/** Stores the original look in settings.v1 from the service worker, as the switch would. */
async function storeOriginalLook(context: BrowserContext): Promise<void> {
  const worker = await serviceWorker(context);
  await worker.evaluate(async () => {
    const { chrome } = globalThis as unknown as StorageScope;
    await chrome.storage.local.set({ 'settings.v1': { look: 'original' } });
  });
}

export const test = base.extend<ExtensionOptions & ExtensionFixtures>({
  look: ['original', { option: true }],
  // A2: Chromium loads extensions only in a persistent context, and only the full Chromium build
  // (channel "chromium", new headless mode) can do it headless; the headless shell cannot.
  context: async ({ browserName, look }, provide) => {
    if (browserName !== 'chromium') {
      throw new Error('Extensions load only in Chromium (A2).');
    }
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    });
    if (look === 'original') {
      await storeOriginalLook(context);
    }
    await provide(context);
    await context.close();
  },
  extensionId: async ({ context }, provide) => {
    const worker = await serviceWorker(context);
    await provide(new URL(worker.url()).host);
  },
});

export const expect = test.expect;

export function extensionPage(extensionId: string, path: string): string {
  return `chrome-extension://${extensionId}${path}`;
}
