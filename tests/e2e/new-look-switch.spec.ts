// D64 (S4, N2): the way between the looks. A fresh profile opens in the new look; the library's
// top menu goes back to the original look in one press, the original look's header and the
// settings come back, every later visit and the options page keep the look from their first
// paint, and nothing but the look in settings.v1 changes: the repositories and the rest of the
// stored data stay as they were. Review B: a switch there and back, with no reload, starts no
// sync and leaves every stored row as it was, the sync's own marks included.
import type { BrowserContext, Page, Worker } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, extensionPage, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 4, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

async function workerOf(context: BrowserContext): Promise<Worker> {
  return context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
}

interface StoredRow {
  readonly id: number;
  /** The sync's own mark of the last run that saw the row; every run that reads it rewrites it. */
  readonly seen: unknown;
}

interface StoredData {
  readonly repos: readonly StoredRow[];
  readonly syncStates: readonly unknown[];
  readonly storage: Readonly<Record<string, unknown>>;
}

/** The rows without the marks a sync writes, which a reload (a sync, D16) changes. */
function withoutSyncMarks(repos: readonly StoredRow[]): readonly unknown[] {
  return repos.map((row) => ({ ...row, seen: null }));
}

/** Counts, in the worker, each sync the pages ask for from now on. */
async function countSyncStarts(worker: Worker): Promise<void> {
  await worker.evaluate(() => {
    const scope = globalThis as unknown as {
      syncStarts: number;
      readonly chrome: {
        readonly runtime: {
          readonly onMessage: { readonly addListener: (listener: (m: unknown) => void) => void };
        };
      };
    };
    // eslint-disable-next-line functional/immutable-data -- the count lives in the worker.
    scope.syncStarts = 0;
    scope.chrome.runtime.onMessage.addListener((message) => {
      if ((message as { readonly type?: unknown }).type === 'sync/start') {
        // eslint-disable-next-line functional/immutable-data -- the count lives in the worker.
        scope.syncStarts += 1;
      }
    });
  });
}

/**
 * The syncs asked for since countSyncStarts, after a round trip from the page: the worker reads a
 * page's messages in order, so a start the page sent before is counted by then.
 */
async function syncStarts(page: Page, worker: Worker): Promise<number> {
  await syncRunning(page);
  return worker.evaluate(() => (globalThis as unknown as { syncStarts: number }).syncStarts);
}

/** Whether a sync runs, as the page asks the worker. */
function syncRunning(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const scope = globalThis as unknown as {
      readonly chrome: {
        readonly runtime: { readonly sendMessage: (message: unknown) => Promise<unknown> };
      };
    };
    const answer = (await scope.chrome.runtime.sendMessage({
      type: 'sync/status',
      payload: {},
    })) as { readonly data?: { readonly running?: boolean } };
    return answer.data?.running !== false;
  });
}

/** The repositories and the sync's state in IndexedDB, and chrome.storage.local without the settings. */
function storedData(worker: Worker): Promise<StoredData> {
  return worker.evaluate(async () => {
    const scope = globalThis as unknown as {
      readonly chrome: {
        readonly storage: {
          readonly local: { readonly get: (keys: null) => Promise<Record<string, unknown>> };
        };
      };
    };
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('repo-organizer');
      request.addEventListener('success', () => {
        resolve(request.result);
      });
      request.addEventListener('error', () => {
        reject(new Error('IndexedDB did not open.'));
      });
    });
    const rowsOf = (store: string) =>
      new Promise<readonly unknown[]>((resolve) => {
        const request = db.transaction([store], 'readonly').objectStore(store).getAll();
        request.addEventListener('success', () => {
          resolve(request.result as readonly unknown[]);
        });
      });
    const rows = (await rowsOf('repos')) as readonly {
      readonly id: number;
      readonly seen: unknown;
    }[];
    const syncStates = await rowsOf('syncState');
    db.close();
    const all = await scope.chrome.storage.local.get(null);
    const storage = Object.fromEntries(
      Object.entries(all).filter(([key]) => key !== 'settings.v1' && !key.startsWith('sync')),
    );
    return { repos: [...rows].sort((a, b) => a.id - b.id), syncStates, storage };
  });
}

async function lookOf(page: Page): Promise<string | null> {
  return page.locator('html').getAttribute('data-look');
}

test('goes back to the original look in one press and here again, keeping the data', async ({
  page,
  context,
  extensionId,
}) => {
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await expect(page.locator('.rn-app')).toBeVisible();
  const worker = await workerOf(context);
  await countSyncStarts(worker);
  await expect.poll(() => syncRunning(page)).toBe(false);
  const before = await storedData(worker);
  expect(before.repos).toHaveLength(COUNT);

  // There and back with no reload: no sync starts and no stored row changes (review B).
  await page.getByRole('button', { name: en['look.menu.label'] }).click();
  await page.getByRole('menuitem', { name: /Back to the original look/ }).click();
  await expect(page.getByRole('banner')).toBeVisible();
  await page.getByRole('button', { name: en['look.switch.toNew'] }).click();
  await expect(page.getByRole('button', { name: en['look.menu.label'] })).toBeFocused();
  expect(await syncStarts(page, worker)).toBe(0);
  expect(await storedData(worker)).toEqual(before);

  await page.getByRole('button', { name: en['look.menu.label'] }).click();
  await page.getByRole('menuitem', { name: /Back to the original look/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'original');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('button', { name: en['look.switch.toNew'] })).toBeFocused();

  await page.reload();
  await expect(page.getByRole('banner')).toBeVisible();
  expect(await lookOf(page)).toBe('original');
  const options = await context.newPage();
  await options.goto(extensionPage(extensionId, '/options.html'));
  await expect(options.locator('html')).toHaveAttribute('data-look', 'original');
  await options.close();

  await page.getByRole('button', { name: en['look.switch.toNew'] }).click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'new');
  await expect(page.locator('.rn-app')).toBeVisible();
  await expect(page.getByRole('button', { name: en['look.menu.label'] })).toBeFocused();
  await page.reload();
  await expect(page.locator('.rn-app')).toBeVisible();

  const after = await storedData(await workerOf(context));
  expect(withoutSyncMarks(after.repos)).toEqual(withoutSyncMarks(before.repos));
  expect(after.storage).toEqual(before.storage);
});

test('switches the look from the settings, which stay in their place', async ({
  page,
  extensionId,
}) => {
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await page.getByRole('button', { name: en['look.menu.label'] }).click();
  await page.getByRole('menuitem', { name: en['header.settings'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['settings.title'] })).toBeVisible();
  // The settings' own switch, after the one in the header of today's page.
  const back = page.getByRole('button', { name: en['look.switch.toOriginal'], exact: true }).last();

  await back.click();

  await expect(page.locator('html')).toHaveAttribute('data-look', 'original');
  const again = page.getByRole('button', { name: en['look.switch.toNew'], exact: true }).last();
  await expect(again).toBeFocused();
  await again.click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'new');
  await expect(page.getByRole('heading', { level: 1, name: en['settings.title'] })).toBeVisible();
});
