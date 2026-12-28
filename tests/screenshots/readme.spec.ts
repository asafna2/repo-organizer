// The screenshots of the README, from the demo library (demo-repos.ts, demo-library.ts) against
// the local mock server: the library (light and dark), a tag's view with its rename open, a
// repository's details, the triage of Unsorted, the token step of the setup, and the panel the
// extension adds to a repository page on github.com (the one shot that loads a real, public
// github.com page, anonymously, so it needs network access). Each writes
// docs/screenshots/<name>.png.
import type { BrowserContext, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from '../e2e/fixtures';
import { startMockGitHub, type MockGitHub } from '../e2e/mock-github-server';
import { pieceTexts } from '../e2e/closed-shadow';
import { connectMockToken, openInEnglish, waitForRepos } from '../e2e/onboarding';
import { DEMO_LINKS, seedDemo } from './demo-library';
import { DEMO_COUNT, DEMO_DATASET } from './demo-repos';

const OUT = 'docs/screenshots';
const VIEWPORT = { width: 1440, height: 900 };

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DEMO_DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** Waits for the fonts and two frames, so the picture is the settled page. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
}

interface Clip {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Takes the shot with every transition and animation at its end, so nothing is caught halfway. */
async function shoot(page: Page, name: string, clip?: Clip): Promise<void> {
  await settle(page);
  await page.screenshot({
    path: `${OUT}/${name}.png`,
    animations: 'disabled',
    ...(clip === undefined ? {} : { clip }),
  });
}

/**
 * Below the header of the pages in the original look, whose language switch names the other
 * language in its own script: every screenshot is in English only.
 */
const BELOW_HEADER = { y: 92, height: 808 };

/** Connects, syncs the demo library, writes its user data and opens the library again. */
async function openDemo(page: Page, context: BrowserContext, extensionId: string): Promise<void> {
  await page.setViewportSize(VIEWPORT);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, DEMO_COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('No service worker.');
  }
  await seedDemo(worker);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: en['head.all.title'] })).toBeVisible();
  await waitForRepos(page, DEMO_COUNT);
}

test('the library', async ({ page, context, extensionId }) => {
  await openDemo(page, context, extensionId);
  await shoot(page, 'library');
  await page.emulateMedia({ colorScheme: 'dark' });
  await shoot(page, 'library-dark');
});

test('a tag, with its rename open', async ({ page, context, extensionId }) => {
  await openDemo(page, context, extensionId);
  const shelf = page.getByRole('main').getByRole('region', { name: en['tags.sidebar.title'] });
  await shelf.getByRole('button', { name: /^self-hosted \d+$/u }).click();
  await page.getByRole('button', { name: en['tags.head.rename'] }).click();
  // The interface isolates a name in its sentence with direction marks (U+2068, U+2069).
  const field = en['tags.manager.newName'].replace('{name}', '\u2068self-hosted\u2069');
  await expect(page.getByLabel(field, { exact: true })).toBeFocused();
  await shoot(page, 'tag-rename');
});

test('the details of a repository', async ({ page, context, extensionId }) => {
  await openDemo(page, context, extensionId);
  await page.locator('[data-nav-index="0"]').click();
  await expect(page.getByRole('complementary', { name: en['details.label'] })).toBeVisible();
  await shoot(page, 'details');
});

test('the triage of Unsorted', async ({ page, context, extensionId }) => {
  await openDemo(page, context, extensionId);
  await page.getByRole('button', { name: en['triage.start'] }).click();
  await expect(page.getByRole('heading', { name: en['triage.title'] })).toBeVisible();
  await shoot(page, 'triage', { x: 230, width: 980, ...BELOW_HEADER });
});

test('the setup asks for a fine-grained token', async ({ page, extensionId }) => {
  await page.setViewportSize({ width: VIEWPORT.width, height: 1400 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openInEnglish(page, extensionId);
  await page.getByRole('button', { name: en['onboarding.start'] }).click();
  await expect(page.getByLabel(en['token.label'])).toBeVisible();
  await shoot(page, 'setup-token', { x: 100, width: 1240, y: BELOW_HEADER.y, height: 1200 });
});

test('the panel on a repository page of github.com', async ({ page, context, extensionId }) => {
  await openDemo(page, context, extensionId);
  const site = await context.newPage();
  await site.setViewportSize(VIEWPORT);
  await site.emulateMedia({ reducedMotion: 'reduce' });
  await site.goto('https://github.com/vitejs/vite', { waitUntil: 'domcontentloaded' });
  const panel = site.locator('[data-repo-organizer="panel"]');
  await expect(panel).toHaveCount(1, { timeout: 30_000 });
  const lastLink = DEMO_LINKS['vitejs/vite']?.at(-1)?.title ?? '';
  await expect
    .poll(async () => (await pieceTexts(site, 'panel')).join(' '), { timeout: 30_000 })
    .toMatch(new RegExp(`${en['inject.state.inLibrary']}.*${lastLink}`, 'su'));
  // The page's head, the panel and the repository's title below it; not the file list, whose
  // latest commits name people: no link to a person's profile may show inside the picture.
  const box = await panel.boundingBox();
  if (box === null) {
    throw new Error('The panel has no box.');
  }
  const bottom = Math.round(box.y + box.height + 85);
  const people = await site.locator('a[data-hovercard-type="user"]').evaluateAll((links) =>
    links
      .map((link) => link.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map((rect) => rect.top),
  );
  expect(people.filter((top) => top < bottom)).toEqual([]);
  await shoot(site, 'github-panel', { x: 0, y: 0, width: VIEWPORT.width, height: bottom });
});
