// T4.19: the folder tree against the local mock server: subfolders are made down from a folder,
// a parent folder shows what its subfolders hold, the sidebar tree opens and closes from the
// keyboard and stays closed after a reload, a folder is renamed and moved, and deleting a folder
// lifts its subfolders one level and keeps every repository.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator } from '../../src/shared/i18n/translate';
import { watchHosts } from './backup';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 8, owned: 2 };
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

function sidebarTree(page: Page) {
  return page.getByRole('tree', { name: en['folders.tree'] });
}

function folderItem(page: Page, name: string) {
  return sidebarTree(page).getByRole('treeitem', { name: new RegExp(`^[\\d.]+\\s?${name}`, 'u') });
}

function actions(page: Page) {
  return page.getByRole('group', { name: en['folders.actions'] });
}

async function title(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function nameIt(page: Page, field: string, name: string): Promise<void> {
  const input = page.getByRole('textbox', { name: field });
  await input.fill(name);
  await input.press('Enter');
}

async function makeSubfolder(page: Page, name: string): Promise<void> {
  await actions(page).getByRole('button', { name: en['folders.newSub'] }).click();
  await nameIt(page, en['folders.new.name'], name);
  await title(page, name);
}

test('makes, opens, closes, renames, moves and deletes folders in the tree', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);

  await page.getByRole('button', { name: en['folders.new'], exact: true }).click();
  await nameIt(page, en['folders.new.name'], 'Research');
  await folderItem(page, 'Research').click();
  await title(page, 'Research');
  await makeSubfolder(page, 'Papers');
  await makeSubfolder(page, 'Drafts');
  await expect(actions(page).getByRole('button', { name: en['folders.newSub'] })).toBeEnabled();

  // A repository in Drafts shows in Research, two levels up.
  await page
    .getByRole('navigation', { name: en['nav.label'], exact: true })
    .getByRole('button', { name: new RegExp(`^${en['nav.all']}`, 'u') })
    .click();
  await waitForRepos(page, COUNT);
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const drafts = details.getByRole('treeitem', { name: /Drafts/u });
  await drafts.press('Space');
  await expect(drafts).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await folderItem(page, 'Research').click();
  await title(page, 'Research');
  await expect(
    page.getByRole('main').getByText(t('repos.count', { count: 1 }), { exact: true }),
  ).toBeAttached();

  // The tree closes from the keyboard and stays closed after a reload.
  await folderItem(page, 'Research').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(folderItem(page, 'Research')).toHaveAttribute('aria-expanded', 'false');
  await expect(folderItem(page, 'Papers')).toHaveCount(0);
  await page.reload();
  await expect(folderItem(page, 'Research')).toHaveAttribute('aria-expanded', 'false');
  await folderItem(page, 'Research').focus();
  await page.keyboard.press('ArrowRight');
  await expect(folderItem(page, 'Papers')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(folderItem(page, 'Papers')).toBeFocused();
  await page.keyboard.press('Enter');
  await title(page, 'Papers');

  // Rename, then move under a new top-level folder.
  await actions(page).getByRole('button', { name: en['folders.rename'] }).click();
  await nameIt(page, en['folders.rename.name'], 'Preprints');
  await title(page, 'Preprints');
  await page.getByRole('button', { name: en['folders.new'], exact: true }).click();
  await nameIt(page, en['folders.new.name'], 'Archive');
  await actions(page).getByRole('button', { name: en['folders.move'] }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: /Research/u })).toHaveCount(0);
  await dialog.getByRole('radio', { name: /Archive/u }).check();
  await dialog.getByRole('button', { name: en['folders.move.submit'] }).click();
  const crumbs = page.getByRole('navigation', { name: en['folders.crumbs'] });
  await expect(crumbs.getByRole('listitem')).toHaveText(['Archive', 'Preprints']);

  // Deleting Archive lifts Preprints to the top level; the repository stays.
  await crumbs.getByRole('button', { name: 'Archive' }).click();
  await title(page, 'Archive');
  await actions(page).getByRole('button', { name: en['folders.delete'] }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm.getByRole('button', { name: en['folders.cancel'] })).toBeFocused();
  await confirm.getByRole('button', { name: en['folders.delete.confirm'] }).click();
  await waitForRepos(page, COUNT);
  await expect(folderItem(page, 'Archive')).toHaveCount(0);
  await expect(folderItem(page, 'Preprints')).toHaveAttribute('aria-level', '1');
  await folderItem(page, 'Preprints').click();
  await expect(
    page.getByRole('main').getByText(t('repos.count', { count: 1 }), { exact: true }),
  ).toBeAttached();
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
