// T6.11 against the local mock server, in two tests. One selects several repositories (a click, a
// Shift click and Space on the focused card), tags them through the preview, applies, and undoes
// from the status. The other unstars two of them keeping them saved in the extension (DELETE
// /user/starred, D49), sees them in the saved view, and undoes, which stars them again (PUT
// /user/starred). Nothing reaches github.com.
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

/** Connects the mock token, waits for the repositories and gives the list. */
async function openLibrary(page: Page, extensionId: string) {
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  return page.getByRole('list', { name: en['grid.label'] });
}

// Phase 6 UI review: two tests, each from its own fresh extension, so a failure in the tag flow
// does not hide the unstar flow.
test('selects, tags through the preview, applies and undoes from the status', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(60_000);
  const hosts = watchHosts(page);
  const grid = await openLibrary(page, extensionId);

  await tagThroughThePreview(page);
  // The tag name is a parameter: t() puts bidi isolates around it.
  await expect(bulkStatus(page)).toContainText(
    new RegExp(`Added the tag .?${TAG}.? to 4 repositories`, 'u'),
  );
  await expect(grid.getByText(TAG, { exact: true })).toHaveCount(4);
  await bulkStatus(page).getByRole('button', { name: en['bulk.undo'] }).click();
  await expect(bulkStatus(page)).toContainText('Undone: 5 changes are back as they were.');
  await expect(grid.getByText(TAG, { exact: true })).toHaveCount(0);
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});

test('unstars keeping them saved in the extension, and the undo stars them again', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(60_000);
  const hosts = watchHosts(page);
  const grid = await openLibrary(page, extensionId);

  // Unstar two of them, keeping them saved in the extension (the default).
  await page.locator('[data-bulk-mode]').click();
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
