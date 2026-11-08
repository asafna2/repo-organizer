// T3.14: tags and a note on a synced repository, from the keyboard; both are searchable; the
// library reminds to export; the export file holds them (and never the token); a replace import
// brings back a deleted tag, and undo removes it again. All against the local mock server.
import { en } from '../../src/shared/i18n/en';
import { exportBackup, importBackup, openLibrary, openSettings, watchHosts } from './backup';
import { expect, test } from './fixtures';
import { MOCK_TOKEN, startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 12, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;
const NOTE = 'לבדוק את הרישיון before using it';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

test('tags and notes from the keyboard, searchable, exported and imported back', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const grid = page.getByRole('list', { name: en['grid.label'] });
  const search = page.getByRole('searchbox', { name: en['search.label'] });

  // Open the first card and tag it from the keyboard alone, in English and in Hebrew.
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const name = (await details.getByRole('heading', { level: 2 }).textContent()) ?? '';
  await details.getByRole('combobox', { name: en['tags.picker.label'] }).focus();
  await page.keyboard.type('research');
  await page.keyboard.press('Enter');
  await page.keyboard.type('מחקר');
  await page.keyboard.press('Enter');
  await expect(details.getByRole('button', { name: /Remove tag .?research/u })).toBeVisible();
  await expect(details.getByRole('button', { name: /Remove tag .?מחקר/u })).toBeVisible();
  await expect(grid.getByText('research')).toBeVisible();

  // The note saves itself, says so with the time (try-out 2026-11-08), and is searchable.
  await expect(details.getByText(en['note.hint'])).toBeVisible();
  await details.getByRole('textbox', { name: en['details.note'] }).fill(NOTE);
  await expect(details.getByText(/^Saved at /u)).toBeVisible();
  await expect(grid.getByText(NOTE)).toBeVisible();
  await details.getByRole('button', { name: en['details.close'] }).click();
  await search.fill('הרישיון');
  // Count the cards: a card's tags are a list of their own.
  await expect(grid.getByRole('article')).toHaveCount(1);
  await expect(grid.getByRole('heading').first()).toHaveText(name);
  await search.fill('research');
  await expect(grid.getByRole('article')).toHaveCount(1);
  await search.fill('');
  await waitForRepos(page, COUNT);

  // Nothing was exported yet: the library says so. Export from the settings page.
  await expect(page.getByText(en['export.banner.never'])).toBeVisible();
  await openSettings(page);
  const backup = await exportBackup(page);
  expect(backup.json.tags.map((tag) => tag.name).toSorted()).toEqual(['research', 'מחקר']);
  expect(backup.json.notes.map((note) => note.body)).toEqual([NOTE]);
  expect(backup.text).not.toContain(MOCK_TOKEN);

  // Delete a tag, then a replace import brings it back, and undo removes it again.
  const rename = page.getByRole('button', { name: /Rename .?research/u });
  await page.getByRole('button', { name: /Delete .?research/u }).click();
  await page.getByRole('button', { name: /Delete .?research.? from every repository/u }).click();
  await expect(rename).toHaveCount(0);
  await importBackup(page, backup.path, 'replace');
  await expect(rename).toBeVisible();
  await page.getByRole('button', { name: en['import.undo'] }).click();
  await expect(page.getByText(en['import.undone'])).toBeVisible();
  await expect(rename).toHaveCount(0);

  // Back in the library the reminder is gone: the export was just now.
  await openLibrary(page);
  await waitForRepos(page, COUNT);
  await expect(page.getByText(en['export.banner.never'])).toHaveCount(0);
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
