// T3.22: links of a repository against the local mock server: a forbidden URL is refused, links
// are added with the kind found while typing, a title is edited, a link moves and is removed, the
// card counts them, search finds the repository by a link's host, and an export imported back
// restores a link removed in between.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { exportBackup, importBackup, openLibrary, openSettings, watchHosts } from './backup';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 12, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** Opens the card at `index` from the keyboard and returns its details and links section. */
async function openCard(page: Page, index: number) {
  await page.locator(`[data-nav-index="${String(index)}"]`).focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const links = details.getByRole('region', { name: en['details.links'] });
  return { details, links, url: links.getByRole('textbox', { name: en['links.url'] }) };
}

test('adds, edits, moves and removes links, finds them by host, and restores them', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const grid = page.getByRole('list', { name: en['grid.label'] });
  const { details, links, url } = await openCard(page, 1);
  const name = (await details.getByRole('heading', { level: 2 }).textContent()) ?? '';
  const title = links.getByRole('textbox', { name: en['links.title'] });

  await url.fill(' JavaScript:alert(1)');
  await url.press('Enter');
  await expect(links.getByRole('alert')).toHaveText(en['errors.links.scheme']);
  await expect(links.getByRole('link')).toHaveCount(0);

  await url.fill('drive.google.com/file/d/abc');
  await expect(links.getByText(/^Detected: .?Google Drive/u)).toBeVisible();
  await title.fill('Research report');
  await title.press('Enter');
  const report = links.getByRole('link', { name: /Research report/u });
  await expect(report).toHaveAttribute('href', 'https://drive.google.com/file/d/abc');
  await expect(report).toHaveAttribute('target', '_blank');
  await expect(report).toHaveAttribute('rel', 'noopener noreferrer');
  await url.fill('example.com/notes');
  await url.press('Enter');
  await expect(links.getByRole('link')).toHaveCount(2);
  await expect(grid.getByText('2 links')).toBeVisible();

  await links.getByRole('button', { name: /Edit the title of .?example\.com/u }).click();
  const edit = links.getByRole('textbox', { name: /New title for/u });
  await edit.fill('Notes page');
  await edit.press('Enter');
  await links.getByRole('button', { name: /Move .?Notes page.? up/u }).click();
  await expect(links.getByRole('link').first()).toContainText('Notes page');
  await links.getByRole('button', { name: /Remove the link .?Notes page/u }).click();
  await expect(links.getByRole('link')).toHaveCount(1);
  await expect(grid.getByText('1 link')).toBeVisible();

  // Search finds the repository by the host of its link.
  await details.getByRole('button', { name: en['details.close'] }).click();
  const search = page.getByRole('searchbox', { name: en['search.label'] });
  await search.fill('drive');
  await expect(grid.getByRole('listitem')).toHaveCount(1);
  await expect(grid.getByRole('heading').first()).toHaveText(name);
  await search.fill('');
  await waitForRepos(page, COUNT);

  // Export, remove the last link, and a replace import brings it back.
  await openSettings(page);
  const backup = await exportBackup(page);
  const live = backup.json.links.filter((link) => link.deletedAt === null);
  expect(live.map((link) => link.url)).toEqual(['https://drive.google.com/file/d/abc']);
  await openLibrary(page);
  await waitForRepos(page, COUNT);
  const again = await openCard(page, 1);
  await again.links.getByRole('button', { name: /Remove the link .?Research report/u }).click();
  await expect(again.links.getByRole('link')).toHaveCount(0);
  await expect(grid.getByText('1 link')).toHaveCount(0);

  await openSettings(page);
  await importBackup(page, backup.path, 'replace');
  await openLibrary(page);
  await waitForRepos(page, COUNT);
  await expect(grid.getByText('1 link')).toBeVisible();
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
