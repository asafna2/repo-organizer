// D66: "Import a tag" in the settings, in the original look, against the local mock server. The
// file's preview lists what happens to each repository; the import then shows the tag in the
// library, whose head says what the import did.
import { en } from '../../src/shared/i18n/en';
import { openSettings } from './backup';
import { expect, test } from './fixtures';
import { SAVABLE_REPOS, starredItemJson } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const TAG = 'AI Game Studio';
const [KEPT] = SAVABLE_REPOS;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

test('imports a tag file from the settings, and shows the tag in the library', async ({
  page,
  extensionId,
}) => {
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await openSettings(page);
  const tagFile = {
    format: 'repo-organizer-tag',
    schemaVersion: 1,
    exportedAt: '2026-12-30T10:00:00.000Z',
    tag: { name: TAG, color: null },
    repos: [{ name: starredItemJson(1).repo.full_name, note: 'Runs the levels.' }, { name: KEPT }],
  };

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: en['tagShare.import.button'] }).click();
  await (
    await chooser
  ).setFiles({
    name: 'repo-organizer-tag-ai-game-studio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tagFile)),
  });
  const rows = page.getByRole('list', { name: en['tagShare.import.list'] }).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: en['tagShare.import.go'], exact: true }).click();

  const head = page.getByRole('heading', { level: 1 });
  await expect(head).toContainText('Tag:');
  await expect(head).toContainText(TAG);
  await expect(page.getByText(/^Imported/u)).toBeVisible();
  const grid = page.getByRole('list', { name: en['grid.label'] });
  await expect(grid.getByRole('article')).toHaveCount(2);
});
