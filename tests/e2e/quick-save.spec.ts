// Try-out 2026-11-12 (D58) against the local mock server. The popup on a repository page saves
// that repository in one click, and the dashboard tab moves at once to its details, which say it
// was just saved, under a strip in the active state, with its card in the active state as well.
// The popup frame stays within Chrome's 600px with its main action in view. The sidebar's "Save a
// repository" opens the details on its own too. Playwright cannot click the toolbar icon, so the
// spec leaves a pending capture of the repository page and opens popup.html as a page, as
// link-capture.spec.ts does; nothing reaches github.com.
import type { Page, Worker } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { watchHosts } from './backup';
import { expect, extensionPage, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const KEPT = 'example-org/beacon-kept';
const HARBOR = 'example-org/harbor-kept';
const HIGHLIGHT = 'rgb(212, 255, 63)';

interface SessionApi {
  readonly chrome: {
    readonly storage: {
      readonly session: { set(items: Record<string, unknown>): Promise<void> };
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

/** What the popup reads first: a capture of `url`, as the context menu leaves one. */
async function leaveCapture(worker: Worker, url: string): Promise<void> {
  await worker.evaluate(
    async (pending) => {
      await (globalThis as unknown as SessionApi).chrome.storage.session.set({
        'capture.pending': { ...pending, expiresAt: Date.now() + 60_000 },
      });
    },
    { url, title: 'A repository on GitHub', stripped: false },
  );
}

async function expectOpenDetails(page: Page, fullName: string): Promise<void> {
  const details = page.getByRole('complementary', { name: en['details.label'] });
  await expect(details.getByText(en['details.justSaved'])).toBeVisible();
  const strip = details.locator('[data-state="active"]').first();
  await expect(strip).toContainText(fullName);
  await expect(strip).toHaveCSS('background-color', HIGHLIGHT);
  const card = page.getByRole('list', { name: en['grid.label'] }).locator('[data-state="active"]');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(fullName.split('/')[1] ?? fullName);
  await expect(card).toBeInViewport();
  // The strip names the open details wherever the page is, its end too (above the footer).
  await expect(strip).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(strip).toBeInViewport({ ratio: 1 });
}

test('saves the repo of a github page from the popup and opens its details at once', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await leaveCapture(worker, `https://github.com/${KEPT}/tree/main`);

  const popup = await context.newPage();
  await popup.goto(extensionPage(extensionId, '/popup.html'));
  const dialog = popup.getByRole('dialog', { name: en['capture.dialog'] });
  // Code review L3: the spec reaches the popup through a capture of the context menu, which is
  // a link the user right-clicked: "the linked repo" (the active tab's would be "this repo").
  const section = dialog.getByRole('region', { name: en['popup.repo.titleLinked'] });
  await expect(section).toContainText(KEPT);
  await expect(section.getByText(en['popup.repo.notInLibrary'])).toBeVisible();
  expect((await dialog.boundingBox())?.height).toBeLessThanOrEqual(600);
  await popup.screenshot({ path: test.info().outputPath('popup-repo-page.png') });

  // Code review M3: the background saves and opens the dashboard; the popup closes itself.
  await section.getByRole('button', { name: en['popup.repo.save'] }).click();

  await expectOpenDetails(page, KEPT);
  // Code review M1: the details read the "just saved" mark once and take it off the route, so a
  // reload or Back does not repeat the notice; the visit mark stays.
  await expect(page).toHaveURL(new RegExp(`#/repo/${KEPT}\\?at=\\d+$`, 'u'));
  expect(page.url()).not.toContain('saved=');
  await page.screenshot({ path: test.info().outputPath('drawer-light.png') });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: test.info().outputPath('drawer-dark.png') });
  expect(github?.requests()).toEqual(expect.arrayContaining(['POST /graphql']));
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});

test('keeps the link form one click away on a repo page, its save button in view', async ({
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
  await leaveCapture(worker, `https://github.com/${KEPT}`);

  const popup = await context.newPage();
  await popup.goto(extensionPage(extensionId, '/popup.html'));
  const dialog = popup.getByRole('dialog', { name: en['capture.dialog'] });
  await dialog.getByRole('button', { name: en['popup.repo.linkToggle'] }).click();

  const save = dialog.getByRole('button', { name: en['capture.save'] });
  await expect(save).toBeInViewport();
  expect((await dialog.boundingBox())?.height).toBeLessThanOrEqual(600);
  await popup.screenshot({ path: test.info().outputPath('popup-link-form.png') });
});

test('opens the details on its own after a save from the sidebar', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const form = page.getByRole('form', { name: en['saved.add.title'] });
  const field = form.getByRole('textbox', { name: en['saved.add.label'] });

  await field.fill(HARBOR);
  await field.press('Enter');

  await expect(form.getByRole('status')).toContainText(HARBOR);
  await expectOpenDetails(page, HARBOR);
  // Code review M2: the details opened on their own; the user may go on typing the next name.
  await expect(field).toBeFocused();
});
