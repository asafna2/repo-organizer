// The screenshots of the README, from the demo library (demo-repos.ts, demo-library.ts) against
// the local mock server: the library (light and dark), a tag's view with its rename open, a
// repository's details, the triage of Unsorted, the token step of the setup, and the panel the
// extension adds to a repository page on github.com, closed and then with its details open: the
// one test that loads a real, public github.com page, anonymously, so it needs network access, and
// that takes twice the pixels. Each shot writes docs/screenshots/<name>.png.
import type { BrowserContext, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from '../e2e/fixtures';
import { startMockGitHub, type MockGitHub } from '../e2e/mock-github-server';
import { clickButton, partTexts, pieceTexts } from '../e2e/closed-shadow';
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

/**
 * The github.com shots: GitHub's large layout, narrower than the library's shots, so the panel
 * reads at the width GitHub shows a README; tall enough for the panel with its details open.
 */
const SITE_VIEWPORT = { width: 1100, height: 1000 };
const PANEL = '[data-repo-organizer="panel"]';
/**
 * CSS pixels kept under the panel: GitHub's title row of the repository and the line under it
 * (findPanelSlot puts the panel above them).
 */
const UNDER_PANEL = 85;
/**
 * What names a person on a repository page: a link to a profile or its hovercard, a commit
 * author's filter, the latest commit. None may show inside a picture.
 */
const PEOPLE = [
  'a[data-hovercard-type="user"]',
  '[data-hovercard-url^="/users/"]',
  'a[href*="?author="]',
  '[data-testid="latest-commit"]',
].join(', ');

/** `text` inside a regular expression, every special character escaped. */
function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/** The text of the panel, as one line. */
async function panelText(site: Page): Promise<string> {
  return (await pieceTexts(site, 'panel')).join(' ');
}

/**
 * Opens the demo library, then the real, public github.com page of vitejs/vite, anonymously, and
 * waits for the page to load and for the panel to show the repository in the library, up to its
 * last link.
 */
async function openVite(page: Page, context: BrowserContext, extensionId: string): Promise<Page> {
  await openDemo(page, context, extensionId);
  const site = await context.newPage();
  await site.setViewportSize(SITE_VIEWPORT);
  await site.emulateMedia({ reducedMotion: 'reduce' });
  await site.goto('https://github.com/vitejs/vite', { waitUntil: 'load' });
  await expect(site.locator(PANEL)).toHaveCount(1, { timeout: 30_000 });
  const inLibrary = literal(en['inject.state.inLibrary']);
  const lastLink = literal(DEMO_LINKS['vitejs/vite']?.at(-1)?.title ?? '');
  await expect
    .poll(async () => panelText(site), { timeout: 30_000 })
    .toMatch(new RegExp(`${inLibrary}.*${lastLink}`, 'su'));
  return site;
}

/**
 * Shoots the settled page from under GitHub's site header, whose sign-in buttons say nothing of
 * the extension, to just under the repository's title, the panel between them. Nothing that names
 * a person may show inside the picture, and the window may not cut it.
 */
async function shootSite(site: Page, name: string): Promise<void> {
  await settle(site);
  const panel = await site.locator(PANEL).boundingBox();
  const header = await site.getByRole('banner').first().boundingBox({ timeout: 5000 });
  if (panel === null || header === null) {
    throw new Error("The panel or GitHub's site header has no box.");
  }
  // One pixel more, past the dark line at the foot of the site header.
  const top = Math.ceil(header.y + header.height) + 1;
  const bottom = Math.round(panel.y + panel.height + UNDER_PANEL);
  expect(top, 'the site header ends above the panel').toBeLessThan(panel.y);
  expect(bottom, 'the window holds the picture').toBeLessThanOrEqual(SITE_VIEWPORT.height);
  const people = await site.locator(PEOPLE).evaluateAll((found) =>
    found
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map((rect) => ({ top: rect.top, bottom: rect.bottom })),
  );
  expect(people.filter((rect) => rect.bottom > top && rect.top < bottom)).toEqual([]);
  await shoot(site, name, { x: 0, y: top, width: SITE_VIEWPORT.width, height: bottom - top });
}

test.describe('on github.com', () => {
  // Twice the pixels: GitHub shows a README narrower than the page, and the panel's text is small.
  test.use({ deviceScaleFactor: 2 });

  // One load for both shots, so they show the same page.
  test('the panel on a repository page, closed and with its details open', async ({
    page,
    context,
    extensionId,
  }) => {
    const site = await openVite(page, context, extensionId);
    await shootSite(site, 'github-panel');

    await clickButton(site, en['inject.panel.open']);
    await expect
      .poll(async () => panelText(site), { timeout: 30_000 })
      .toContain(en['inject.panel.close']);
    // The titles of the open sections, matched whole: user text in the closed panel cannot pass
    // for them.
    const sections = [en['inject.tags.title'], en['inject.note.title'], en['inject.links.title']];
    await expect
      .poll(() => partTexts(site, 'panel', 'ro-section-title'), { timeout: 30_000 })
      .toEqual(expect.arrayContaining(sections));
    expect(await panelText(site)).not.toContain(en['inject.panel.loading']);
    // The mouse leaves the panel, so no button in the picture shows its hover.
    await site.mouse.move(1, 1);
    await shootSite(site, 'github-panel-details');
  });
});
