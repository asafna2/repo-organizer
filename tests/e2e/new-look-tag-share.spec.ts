// D66: a tag is shared as a file, in the new look, against the local mock server. "Export" under
// the head of a tag's view asks GitHub about each repository first: the public ones go in the file
// with their notes and links, and a private one stays out, with a link to its settings. "Import a
// tag" on the shelf shows what happens to each repository before anything is written, then saves
// the new ones, tags them all and shows the tag, with Undo.
import { readFile } from 'node:fs/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { ownedRepoJson, SAVABLE_REPOS, starredItemJson } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { seedOrganized, seedTagging } from './seed-user-data';

const DATASET = { starred: 4, owned: 2, privateOwned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const TAG = 'AI Game Studio';
const PUBLIC = starredItemJson(0).repo.full_name;
const PRIVATE = ownedRepoJson(0, DATASET).full_name;
const [KEPT] = SAVABLE_REPOS;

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

async function connect(page: Page, extensionId: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
}

/** The tag on a public starred repository with a note and links, and on a private one of yours. */
async function seedTag(page: Page, context: BrowserContext): Promise<void> {
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('No service worker.');
  }
  await seedOrganized(worker, {
    fullName: PUBLIC,
    folders: [],
    tags: [TAG],
    note: 'The engine of the studio.',
    links: [
      { url: 'https://example.com/engine', title: 'Engine docs' },
      { url: `https://github.com/${PRIVATE}/wiki`, title: 'The private wiki' },
    ],
  });
  await seedTagging(worker, PRIVATE, TAG);
  await page.reload();
  await expect(tagNamed(page, TAG)).toHaveAccessibleName(`${TAG} 2`);
}

test('exports the public repositories of a tag, and keeps the private one out', async ({
  page,
  context,
  extensionId,
}) => {
  await connect(page, extensionId);
  await seedTag(page, context);
  await tagNamed(page, TAG).click();
  await expect(head(page)).toContainText(TAG);

  await page.getByRole('button', { name: en['tagShare.export.button'], exact: true }).click();

  const form = page.getByRole('form', { name: /^Export \u2068?AI Game Studio\u2069?$/u });
  await expect(form).toContainText(`The file gets 1 repository: ${PUBLIC}`);
  await expect(form).toContainText(new RegExp(`\u2068?${PRIVATE}\u2069? is private\\.`, 'u'));
  await expect(form.getByRole('link', { name: 'Open its settings on GitHub' })).toHaveAttribute(
    'href',
    `https://github.com/${PRIVATE}/settings`,
  );
  const download = page.waitForEvent('download');
  await form.getByRole('button', { name: en['tagShare.export.download'] }).click();
  const file = await download;

  expect(file.suggestedFilename()).toBe('repo-organizer-tag-ai-game-studio.json');
  const text = await readFile(await file.path(), 'utf8');
  expect(text).not.toContain(PRIVATE);
  expect(JSON.parse(text)).toMatchObject({
    format: 'repo-organizer-tag',
    tag: { name: TAG },
    repos: [
      {
        name: PUBLIC,
        note: 'The engine of the studio.',
        links: [{ url: 'https://example.com/engine', title: 'Engine docs' }],
      },
    ],
  });
  await expect(page.getByText(/^Saved to your downloads/u)).toBeVisible();
  expect(github?.requests()).toEqual(expect.arrayContaining(['POST /graphql']));
});

test('imports a tag file from the shelf, and undoes the import', async ({ page, extensionId }) => {
  await connect(page, extensionId);
  const tagFile = {
    format: 'repo-organizer-tag',
    schemaVersion: 1,
    exportedAt: '2026-12-30T10:00:00.000Z',
    tag: { name: TAG, color: 'sky' },
    repos: [
      { name: PUBLIC, note: 'Runs the levels.' },
      { name: KEPT, links: [{ url: 'https://example.com/kept', title: 'Kept docs' }] },
      { name: 'example-org/no-such-repo' },
    ],
  };
  const chooser = page.waitForEvent('filechooser');
  await shelfOf(page).getByRole('button', { name: en['tagShare.import.button'] }).click();
  await (
    await chooser
  ).setFiles({
    name: 'repo-organizer-tag-ai-game-studio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tagFile)),
  });

  const rows = page.getByRole('list', { name: en['tagShare.import.list'] }).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('In your library');
  await expect(rows.nth(1)).toContainText('New');
  await expect(page.getByText(/^GitHub did not find 1 repository/u)).toBeVisible();
  await page.getByRole('button', { name: 'Import', exact: true }).click();

  await expect(head(page)).toContainText(TAG);
  await expect(tagNamed(page, TAG)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.rn-card')).toHaveCount(2);
  await expect(page.getByText(/^Imported/u)).toBeVisible();
  await page.getByRole('button', { name: en['tagShare.import.undo'], exact: true }).click();

  await expect(page.getByText(en['tagShare.import.undone'])).toBeVisible();
  await expect(tagNamed(page, TAG)).toHaveCount(0);
});
