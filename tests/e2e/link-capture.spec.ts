// T7.19 (FR-17, A39, PRD 3.10 M2) against the local mock server: Playwright cannot click the toolbar
// icon or the browser's context menu, so the spec leaves a pending context menu capture in
// chrome.storage.session through the service worker, as the menu click would, and opens
// popup.html as a page. The popup shows the exact address without its token-like part, where it
// came from, and saves it to a picked repository; the pending capture is gone after the first
// read; and the dashboard's route of that repository shows the link in its details.
import type { Worker } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, extensionPage, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const REPO = 'example-org/atlas-00000';
const CAPTURED = 'https://docs.example.com/document/d/research';
// A token-like query part, stripped before anything is kept (url-hygiene.ts).
const WITH_SECRET = `${CAPTURED}?access_token=fake-value-for-the-e2e-000000`;

interface SessionApi {
  readonly chrome: {
    readonly storage: {
      readonly session: {
        set(items: Record<string, unknown>): Promise<void>;
        get(key: string): Promise<Record<string, unknown>>;
      };
    };
  };
}

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function pendingCapture(worker: Worker): Promise<unknown> {
  return worker.evaluate(
    async () =>
      (await (globalThis as unknown as SessionApi).chrome.storage.session.get('capture.pending'))[
        'capture.pending'
      ],
  );
}

test('saves a pending context menu capture from the popup, and the repo lists the link', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await worker.evaluate(async (url) => {
    const pending = { url, title: 'Competitor research', stripped: false };
    await (globalThis as unknown as SessionApi).chrome.storage.session.set({
      'capture.pending': { ...pending, expiresAt: Date.now() + 60_000 },
    });
  }, WITH_SECRET);

  const popup = await context.newPage();
  await popup.goto(extensionPage(extensionId, '/popup.html'));
  const dialog = popup.getByRole('dialog', { name: en['capture.dialog'] });
  await expect(dialog.getByText(CAPTURED, { exact: true })).toBeVisible();
  await expect(dialog.getByText(en['capture.source.pending'])).toBeVisible();
  await expect(dialog.getByText(en['capture.stripped'])).toBeVisible();
  expect(await pendingCapture(worker)).toBeUndefined();

  await dialog.getByRole('searchbox', { name: en['capture.search'] }).fill('atlas');
  await dialog.getByRole('checkbox', { name: REPO }).check();
  await dialog.getByRole('button', { name: en['capture.save'] }).click();
  await expect(dialog.getByRole('status')).toContainText(en['capture.savedTitle']);
  await expect(dialog.getByRole('status')).toContainText(REPO);

  await page.goto(extensionPage(extensionId, `/dashboard.html#/repo/${REPO}`));
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const links = details.getByRole('region', { name: en['details.links'] });
  const link = links.getByRole('link', { name: /Competitor research/u });
  await expect(link).toBeVisible();
  expect(await link.getAttribute('href')).toBe(CAPTURED);
});
