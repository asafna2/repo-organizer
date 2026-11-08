// T4.11: folders and the unsorted queue against the local mock server. A new folder is made in the
// sidebar, a repository goes into it from the details pane and leaves the unsorted count, the
// folder's route shows it, and then 10 repositories are triaged from the keyboard alone (t tags,
// f files, s skips for the session). Nothing is requested from github.com; `o` is not pressed.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator } from '../../src/shared/i18n/translate';
import { watchHosts } from './backup';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 12, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;
// Visible text comes from the English catalog, so a wording change cannot break a step (review L9).
const t = createTranslator('en');

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

// "Views" also holds the follow-up view's entry from Phase 5, so the unsorted one is named.
function unsortedButton(page: Page) {
  return page
    .getByRole('navigation', { name: en['folders.views'], exact: true })
    .getByRole('button', { name: new RegExp(`^${en['nav.unsorted']}`, 'u') });
}

async function makeFolder(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: en['folders.new'], exact: true }).click();
  const field = page.getByRole('textbox', { name: en['folders.new.name'] });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('treeitem', { name: new RegExp(name, 'u') })).toBeVisible();
}

/** The name of the repository on the triage card. */
function currentTitle(page: Page) {
  return page.getByRole('article').getByRole('heading', { level: 2 });
}

/** Runs one triage step from the keyboard and waits for the next repository. */
async function triageStep(page: Page, step: number): Promise<void> {
  const before = (await currentTitle(page).textContent()) ?? '';
  if (step % 3 === 2) {
    await page.keyboard.press('s');
  } else if (step % 3 === 1) {
    await page.keyboard.press('f');
    await expect(page.getByRole('article').getByRole('treeitem').first()).toBeFocused();
    await page.keyboard.press('Space');
  } else {
    await page.keyboard.press('t');
    const field = page.getByRole('combobox', { name: en['tags.picker.label'] });
    await expect(field).toBeFocused();
    await page.keyboard.type('e2e');
    await page.keyboard.press('Enter');
  }
  await expect(currentTitle(page)).not.toHaveText(before);
  await expect(currentTitle(page)).toBeFocused();
}

test('files a repository, counts the unsorted ones and triages 10 from the keyboard', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await expect(unsortedButton(page)).toHaveText(`${en['nav.unsorted']}${String(COUNT)}`);

  await makeFolder(page, 'Research');
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const picker = details.getByRole('region', { name: en['details.folders'] });
  await picker.getByRole('treeitem', { name: /Research/u }).press('Space');
  await expect(picker.getByRole('treeitem', { name: /Research/u })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(unsortedButton(page)).toHaveText(`${en['nav.unsorted']}${String(COUNT - 1)}`);
  await details.getByRole('button', { name: en['details.close'] }).click();

  await page.getByRole('treeitem', { name: /Research/u }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Research' })).toBeVisible();
  await expect(
    page.getByRole('main').getByText(t('repos.count', { count: 1 }), { exact: true }),
  ).toBeAttached();

  await unsortedButton(page).click();
  await expect(
    page.getByRole('heading', { level: 1, name: en['head.unsorted.title'] }),
  ).toBeVisible();
  await page.getByRole('button', { name: en['triage.start'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['triage.title'] })).toBeVisible();
  await expect(currentTitle(page)).toBeFocused();
  for (let step = 0; step < 10; step += 1) {
    await triageStep(page, step);
  }

  // 10 steps: 4 tags, 3 folders and 3 skips; the skipped ones are not stored.
  await expect(
    page.getByText(t('triage.progress', { done: 7, total: COUNT - 1 }), { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: en['triage.back'] }).first().click();
  await waitForRepos(page, COUNT);
  await expect(unsortedButton(page)).toHaveText(`${en['nav.unsorted']}${String(COUNT - 8)}`);
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
