// Round 29 (S18, 2026-12-27): renaming a tag in the new look, against the local mock server. A press
// on the misspelt tag in the shelf shows its repositories; "Rename" under the head opens a field
// on its name, and a save renames it on every repository with it, in the head and in the shelf.
// A name another tag has offers to merge the two: the view and the shelf then show that tag, with
// Undo, which brings the first one back. "Manage the tags" opens the settings at their tags.
import type { BrowserContext, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { starredItemJson } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { seedOrganized, seedTagging } from './seed-user-data';
import { smallTargets } from './target-checks';

const DATASET = { starred: 5, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

const shelfOf = (page: Page) =>
  page.getByRole('main').getByRole('region', { name: en['tags.sidebar.title'] });
const tagNamed = (page: Page, name: string) =>
  shelfOf(page).getByRole('button', { name: new RegExp(`^${name} \\d+$`, 'u') });
const head = (page: Page) => page.getByRole('heading', { level: 1 });
/** A text of t(), whose string parameters sit in bidi isolates. */
const isolated = (text: string) =>
  new RegExp(`^${text.replace(/\{(\w+)\}/gu, '\u2068?.+\u2069?')}$`, 'u');

/** The library in English: "autmation" on two repositories and "automation" on a third. */
async function showLibrary(page: Page, context: BrowserContext, extensionId: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('No service worker.');
  }
  const name = (index: number) => starredItemJson(index).repo.full_name;
  const seed = (index: number, tags: readonly string[]) =>
    seedOrganized(worker, { fullName: name(index), folders: [], tags, note: null });
  await seed(0, ['autmation']);
  await seedTagging(worker, name(1), 'autmation');
  await seed(2, ['automation']);
  await page.reload();
  await expect(tagNamed(page, 'autmation')).toHaveAccessibleName('autmation 2');
}

test('renames a tag from the head of its view, and merges it into one of that name', async ({
  page,
  context,
  extensionId,
}) => {
  await showLibrary(page, context, extensionId);
  await tagNamed(page, 'autmation').click();
  await expect(head(page)).toHaveText(isolated(en['tags.head.title']));
  await expect(head(page)).toContainText('autmation');
  const rename = page.getByRole('button', { name: en['tags.head.rename'], exact: true });

  await rename.click();

  const field = page.getByRole('textbox', { name: /^New name for/u });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('autmation');
  await expect(
    page.getByText('The name changes on all 2 repositories with this tag.'),
  ).toBeVisible();
  expect(await smallTargets(page, '.rn-special-head')).toEqual([]);
  await field.fill('automated');
  await field.press('Enter');

  await expect(page.getByText('The name changed on all 2 repositories.')).toBeVisible();
  await expect(head(page)).toContainText('automated');
  await expect(tagNamed(page, 'automated')).toHaveAttribute('aria-pressed', 'true');
  await expect(tagNamed(page, 'autmation')).toHaveCount(0);
  await expect(page.locator('.rn-card')).toHaveCount(2);
  await expect(rename).toBeFocused();

  await rename.click();
  await field.fill('Automation');
  await field.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Merge the two tags?' })).toBeVisible();
  await page.getByRole('button', { name: /^Merge .*automated.* into .*automation/u }).click();

  await expect(tagNamed(page, 'automation')).toHaveAttribute('aria-pressed', 'true');
  await expect(tagNamed(page, 'automation')).toHaveAccessibleName('automation 3');
  await expect(tagNamed(page, 'automated')).toHaveCount(0);
  await expect(head(page)).toContainText('automation');
  await expect(page.locator('.rn-card')).toHaveCount(3);
  await expect(page.getByText(isolated(en['undo.label.mergeTag']))).toBeVisible();
  await page.getByRole('button', { name: en['bulk.undo'], exact: true }).click();

  await expect(tagNamed(page, 'automated')).toHaveAccessibleName('automated 2');
  await expect(tagNamed(page, 'automation')).toHaveAccessibleName('automation 1');
});

test('opens the settings at their tags from "Manage the tags"', async ({
  page,
  context,
  extensionId,
}) => {
  await showLibrary(page, context, extensionId);

  await shelfOf(page).getByRole('button', { name: en['look.shelf.manage'] }).click();

  await expect(page).toHaveURL(/#\/settings\/tags$/u);
  const tags = page.getByRole('heading', { level: 2, name: en['tags.manager.title'] });
  await expect(tags).toBeFocused();
  await expect(tags).toBeInViewport();
  const top = await tags.evaluate((element) => element.getBoundingClientRect().top);
  expect(top).toBeLessThan(120);
});
