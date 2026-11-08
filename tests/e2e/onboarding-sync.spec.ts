// T2.17: a fresh profile connects a (fake) token, the background syncs from the local mock
// server, and the library searches and filters the result, in Chromium. Review M8: the service
// worker's requests are not visible to Playwright (A3), so the guard is checked at both ends: the
// CSP of the E2E build lets the extension connect to the mock only, and the mock log holds the
// requests the sync needed.
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import {
  ownedRepoJson,
  starredItemJson,
  startMockGitHub,
  type MockDataset,
  type MockGitHub,
} from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET: MockDataset = { starred: 60, owned: 8, privateOwned: 2 };

const repos = [
  ...Array.from({ length: DATASET.starred }, (_, index) => starredItemJson(index).repo),
  ...Array.from({ length: DATASET.owned }, (_, index) => ownedRepoJson(index, DATASET)),
];

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

test('connects a token, syncs, then searches and filters the library', async ({
  page,
  extensionId,
}) => {
  await connectMockToken(page, extensionId);
  await waitForRepos(page, repos.length);
  const grid = page.getByRole('list', { name: en['grid.label'] });

  await page.getByRole('searchbox', { name: en['search.label'] }).fill('lantern');
  await expect(page).toHaveURL(/#\/\?q=lantern$/);
  const lanterns = repos.filter((repo) => repo.name.startsWith('lantern'));
  await expect(grid.getByRole('listitem')).toHaveCount(lanterns.length);
  await expect(grid.getByRole('heading').first()).toContainText('lantern');

  await page.getByRole('button', { name: en['filters.clear'] }).click();
  await page.getByLabel(en['filters.language']).selectOption('Rust');
  await page.getByLabel(en['filters.fork'], { exact: true }).selectOption('exclude');
  await expect(page).toHaveURL(/lang=Rust&fork=exclude/);
  const rustNoForks = repos.filter((repo) => repo.language === 'Rust' && !repo.fork);
  expect(rustNoForks.length).toBeGreaterThan(0);
  await waitForRepos(page, rustNoForks.length, 5_000);
  // The virtual grid renders what the window shows and a buffer (D52), so the number of results
  // is the list's size, not the number of cards in the DOM (the bulk area of Phase 6 moved the
  // grid down, and fewer rows fit the window).
  await expect(grid.getByRole('listitem').first()).toHaveAttribute(
    'aria-setsize',
    String(rustNoForks.length),
  );

  await page.getByRole('button', { name: new RegExp(`^${en['nav.mine']}`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['head.mine.title'] })).toBeVisible();

  // Right to left, a left-to-right name lines up with the inline end of its card (Main.dc.html).
  await page.getByRole('button', { name: en['filters.clear'] }).first().click();
  await waitForRepos(page, repos.length, 5_000);
  const toHebrew = `${en['language.toggle.label']} ${en['language.toggle.aria']}`;
  await page.getByRole('button', { name: toHebrew, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const gap = await page
    .locator('ul article h3 bdi')
    .first()
    .evaluate((bdi) => {
      const range = document.createRange();
      range.selectNodeContents(bdi.lastElementChild ?? bdi);
      return bdi.getBoundingClientRect().right - range.getBoundingClientRect().right;
    });
  expect(Math.abs(gap)).toBeLessThan(2);

  const csp = await page.evaluate(async () => {
    const manifest = (await (await fetch('/manifest.json')).json()) as {
      readonly content_security_policy?: { readonly extension_pages?: string };
    };
    return manifest.content_security_policy?.extension_pages ?? '';
  });
  expect(csp).toContain("connect-src 'self' http://127.0.0.1:43117;");
  expect(csp).not.toContain('github.com');
  const log = github?.requests() ?? [];
  expect(log).toEqual(expect.arrayContaining(['GET /user', 'GET /user/repos']));
  expect(log.filter((line) => line === 'GET /user/starred').length).toBeGreaterThanOrEqual(
    Math.ceil(DATASET.starred / 100),
  );
});
