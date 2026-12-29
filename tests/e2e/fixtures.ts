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

interface ExtensionScope {
  readonly chrome: {
    readonly storage: {
      readonly local: {
        readonly get: (key: string) => Promise<Record<string, unknown>>;
        readonly set: (items: object) => Promise<void>;
      };
    };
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

/** The settings.v1 record as `worker` reads it. */
async function readSettings(worker: Worker): Promise<unknown> {
  return worker.evaluate(async () => {
    const { chrome } = globalThis as unknown as ExtensionScope;
    return (await chrome.storage.local.get('settings.v1'))['settings.v1'];
  });
}

/**
 * D8: the settings.v1 record once it holds a language, as the install or update event writes
 * it; rejects when none comes within 10 seconds.
 */
async function waitForStoredLocale(worker: Worker): Promise<object> {
  return worker.evaluate(async () => {
    const { chrome } = globalThis as unknown as ExtensionScope;
    const deadline = Date.now() + 10_000;
    const poll = async (): Promise<object> => {
      const record = (await chrome.storage.local.get('settings.v1'))['settings.v1'];
      if (typeof record === 'object' && record !== null && 'locale' in record) {
        return record;
      }
      if (Date.now() > deadline) {
        throw new Error('No language was stored (D8).');
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
      return poll();
    };
    return poll();
  });
}

/**
 * Stores the original look in settings.v1 from the service worker, as the switch would. D8: the
 * install event stores the language first, and the look is merged into that record once it is
 * there, so neither write replaces the other.
 */
async function storeOriginalLook(context: BrowserContext): Promise<void> {
  const worker = await serviceWorker(context);
  const record = await waitForStoredLocale(worker);
  await worker.evaluate(async (stored) => {
    const { chrome } = globalThis as unknown as ExtensionScope;
    await chrome.storage.local.set({ 'settings.v1': { ...stored, look: 'original' } });
  }, record);
}

/** The settings.v1 record as the service worker reads it. */
export async function storedSettings(context: BrowserContext): Promise<unknown> {
  return readSettings(await serviceWorker(context));
}

export const test = base.extend<ExtensionOptions & ExtensionFixtures>({
  look: ['original', { option: true }],
  // A2: Chromium loads extensions only in a persistent context, and only the full Chromium build
  // (channel "chromium", new headless mode) can do it headless; the headless shell cannot.
  // Playwright's own deviceScaleFactor reaches the launch only when a spec sets it (the README
  // shots of github.com take 2), so every other launch stays as it was.
  context: async ({ browserName, look, deviceScaleFactor }, provide) => {
    if (browserName !== 'chromium') {
      throw new Error('Extensions load only in Chromium (A2).');
    }
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      ...(deviceScaleFactor === undefined ? {} : { deviceScaleFactor }),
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
