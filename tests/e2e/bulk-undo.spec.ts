// T6.11 against the local mock server: select several repositories (a click, a Shift click and
// Space on the focused card), tag them through the preview, apply, and undo from the status; then
// unstar two of them keeping them saved in the extension (DELETE /user/starred, D49), see them in
// the saved view, and undo, which stars them again (PUT /user/starred). Nothing reaches github.com.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { watchHosts } from './backup';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 8, owned: 1, starWrite: true };
const COUNT = DATASET.starred + DATASET.owned;
const TAG = 'e2e-batch';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** The select box of a card; its name ends in bidi isolates around the repository name. */
function selectBox(page: Page, name: string) {
  return page.getByRole('checkbox', { name: new RegExp(`/${name}`, 'u') });
}

function bar(page: Page) {
  return page.getByRole('region', { name: en['bulk.bar.label'] });
}

function bulkStatus(page: Page) {
  return page.locator('[data-bulk-status]');
}

async function tagThroughThePreview(page: Page): Promise<void> {
  // Space on the focused card selects it and does not open it.
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Space');
  await expect(bar(page).getByText('1 selected')).toBeVisible();
  await expect(page.getByRole('complementary', { name: en['details.label'] })).toHaveCount(0);
  await selectBox(page, 'beacon-00001').click();
  await selectBox(page, 'harbor-00003').click({ modifiers: ['Shift'] });
  await expect(bar(page).getByText('4 selected')).toBeVisible();

  await bar(page).getByRole('button', { name: en['bulk.action.tag'], exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Tags of 4 repositories' });
  await picker.getByRole('textbox', { name: en['bulk.tag.name'] }).fill(TAG);
  await picker.getByRole('button', { name: en['bulk.tag.addPreview'] }).click();
  const preview = page.getByRole('dialog', { name: en['bulk.preview.title'] });
  await expect(preview.getByText('4 repositories will change')).toBeVisible();
  await expect(preview.getByText('A new tag will be created.')).toBeVisible();
  await preview.getByRole('button', { name: 'Apply to 4 repositories' }).click();
}

test('selects, tags through the preview, applies and undoes; unstars keeping them saved and undoes', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const grid = page.getByRole('list', { name: en['grid.label'] });

  await tagThroughThePreview(page);
  // The tag name is a parameter: t() puts bidi isolates around it.
  await expect(bulkStatus(page)).toContainText(
    new RegExp(`Added the tag .?${TAG}.? to 4 repositories`, 'u'),
  );
  await expect(grid.getByText(TAG, { exact: true })).toHaveCount(4);
  await bulkStatus(page).getByRole('button', { name: en['bulk.undo'] }).click();
  await expect(bulkStatus(page)).toContainText('Undone: 5 changes are back as they were.');
  await expect(grid.getByText(TAG, { exact: true })).toHaveCount(0);

  // Unstar two of them, keeping them saved in the extension (the default).
  await bar(page).getByRole('button', { name: en['bulk.clear'], exact: true }).click();
  await selectBox(page, 'compass-00002').click();
  await selectBox(page, 'harbor-00003').click();
  await bar(page).getByRole('button', { name: en['bulk.action.unstar'], exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Unstar 2 repositories on GitHub?' });
  await expect(confirm.getByRole('radio', { name: en['bulk.unstar.keep'] })).toBeChecked();
  await expect(confirm.getByText(en['bulk.warning.unstarMayLeaveLists'])).toBeVisible();
  await confirm.getByRole('button', { name: 'Unstar 2 repositories' }).click();
  const run = page.getByRole('dialog', { name: en['bulk.run.title.unstar'] });
  await expect(run.getByText('Unstarred 2 repositories.')).toBeVisible({ timeout: 15_000 });
  await run.getByRole('button', { name: en['bulk.run.close'] }).click();
  expect(github?.requests()).toEqual(
    expect.arrayContaining([
      'DELETE /user/starred/example-org/compass-00002',
      'DELETE /user/starred/example-org/harbor-00003',
    ]),
  );

  await page.getByRole('button', { name: /^Saved in extension/u }).click();
  await expect(grid.getByRole('article')).toHaveCount(2);
  await bulkStatus(page).getByRole('button', { name: en['bulk.undo'] }).click();
  const restar = page.getByRole('dialog', { name: en['bulk.run.title.restar'] });
  await expect(restar.getByText('Starred 2 repositories again.')).toBeVisible({ timeout: 15_000 });
  await restar.getByRole('button', { name: en['bulk.run.close'] }).click();
  await expect(grid.getByRole('article')).toHaveCount(0);
  expect(github?.requests()).toEqual(
    expect.arrayContaining([
      'PUT /user/starred/example-org/compass-00002',
      'PUT /user/starred/example-org/harbor-00003',
    ]),
  );
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
