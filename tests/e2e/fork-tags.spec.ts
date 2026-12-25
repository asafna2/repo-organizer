// D63 (the user's request of 2026-12-25): a tag on the original also shows on the user's own
// fork of it, with a dashed border, and search and the tag filter find the fork by it; the fork's
// details show it in the "From the original" box and open the original. With the setting off
// the fork no longer matches, and on github.com its head no longer draws the tag; on again, it
// matches. On github.com the fork's closed head draws the tag dashed, and the original's page
// links "You have a fork: ..." to the fork, in the same tab. With FORK_SHOTS set to a folder,
// full-page screenshots of the filtered library, the fork's details, the settings section and
// the fork's page go there (they are never committed), and the same four in Hebrew go to the
// folder of that name with "-he" after it. The details are shot in a viewport tall enough for
// the whole pane, with the window at its top (review of 2026-12-25: a scrolled window painted
// the pane's sticky strip in the middle of the page).
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { en } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import { openLibrary, openSettings } from './backup';
import { partTexts, pieceMatches, pieceStyle } from './closed-shadow';
import { expect, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 2, forkUpstreams: true };
/** The starred repositories, the starred upstream of the one fork (toolkit-001), the owned ones. */
const COUNT = DATASET.starred + 1 + DATASET.owned;
const FORK = 'example-user/toolkit-001';
const ORIGINAL = 'example-org/toolkit-001';
const TAG = 'React';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** The repository pages of the fork and of its original, from the capture of a repository page. */
function pageFor(url: URL): string | null {
  return [`/${FORK}`, `/${ORIGINAL}`].includes(url.pathname)
    ? renamed(fixture('repo-page'), { 'example-user/Hello-World': url.pathname.slice(1) })
    : null;
}

/** The labels the helpers look for, in the page's language. */
type Labels = Readonly<Record<'grid.label' | 'details.label', string>>;

/** FORK_SHOTS, or null when screenshots are not asked for. */
function shotsFolder(): string | null {
  const folder = process.env.FORK_SHOTS;
  return folder === undefined || folder === '' ? null : folder;
}

/** A full-page screenshot in FORK_SHOTS (the Hebrew ones in FORK_SHOTS-he), when it is set. */
async function shot(page: Page, name: string, locale: 'en' | 'he' = 'en'): Promise<void> {
  const base = shotsFolder();
  if (base === null) {
    return;
  }
  const folder = locale === 'en' ? base : `${base}-he`;
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: join(folder, `${name}.png`), fullPage: true });
}

/** The details, shot whole: a viewport tall enough for the pane, the window at its top. */
async function detailsShot(page: Page, locale: 'en' | 'he' = 'en'): Promise<void> {
  if (shotsFolder() === null) {
    return;
  }
  await page.setViewportSize({ width: 1440, height: 1700 });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await shot(page, 'fork-details', locale);
  await page.setViewportSize({ width: 1440, height: 900 });
}

function grid(page: Page, labels: Labels = en) {
  return page.getByRole('list', { name: labels['grid.label'] });
}

/** The grid's item of `fullName`: its card and the button that opens it. */
function cardOf(page: Page, fullName: string) {
  return grid(page)
    .locator(':scope > li')
    .filter({ has: page.getByRole('button', { name: new RegExp(fullName, 'u') }) });
}

function details(page: Page, labels: Labels = en) {
  return page.getByRole('complementary', { name: labels['details.label'] });
}

/** Opens the details of `fullName` from its card. */
async function openDetails(page: Page, fullName: string, labels: Labels = en): Promise<void> {
  await grid(page, labels)
    .getByRole('button', { name: new RegExp(fullName, 'u') })
    .click();
  await expect(details(page, labels).getByRole('heading', { level: 2 })).toHaveText(
    new RegExp(fullName, 'u'),
  );
}

/** The cards the library shows for the search `query`. */
async function expectFound(page: Page, query: string, names: readonly string[]): Promise<void> {
  await page.getByRole('searchbox', { name: en['search.label'] }).fill(query);
  await expect(grid(page).getByRole('article')).toHaveCount(names.length);
  for (const name of names) {
    await expect(cardOf(page, name)).toHaveCount(1);
  }
}

/** Tags the original in its details; the fork's card then shows the tag, dashed. */
async function tagOriginal(page: Page): Promise<void> {
  await openDetails(page, ORIGINAL);
  const pane = details(page);
  await expect(pane.getByRole('region', { name: en['fork.yourFork'] })).toContainText(FORK);
  await pane.getByRole('combobox', { name: en['tags.picker.label'] }).focus();
  await page.keyboard.type(TAG);
  await page.keyboard.press('Enter');
  await expect(
    pane.getByRole('button', { name: new RegExp(`Remove tag .?${TAG}`, 'u') }),
  ).toBeVisible();
  await expect(pane.getByText(en['tags.onForks'])).toBeVisible();
  await pane.getByRole('button', { name: en['details.close'] }).click();

  const sticker = cardOf(page, FORK).locator('[data-tone]', { hasText: TAG });
  await expect(sticker).toHaveClass(/border-dashed/u);
  await expect(sticker).toHaveAttribute(
    'title',
    new RegExp(`From the original: .?${ORIGINAL}`, 'u'),
  );
  await expect(cardOf(page, FORK)).toContainText(en['card.ownFork']);
}

/** The fork's details: the box of the original's tags, and "Open the original". */
async function openOriginalFromFork(page: Page): Promise<void> {
  await openDetails(page, FORK);
  const pane = details(page);
  await expect(pane.getByRole('list', { name: en['tags.fromOriginal.list'] })).toHaveText(TAG);
  await expect(pane.getByText(en['tags.fromOriginal'], { exact: true })).toBeVisible();
  await expect(pane.getByRole('button', { name: en['tags.fromOriginal.edit'] })).toBeVisible();
  await detailsShot(page);
  await pane.getByRole('button', { name: en['fork.openOriginal'] }).click();
  await expect(pane.getByRole('heading', { level: 2 })).toHaveText(new RegExp(ORIGINAL, 'u'));
  await pane.getByRole('button', { name: en['details.close'] }).click();
}

/** The fork's page on github.com: its head draws the original's tag dashed, or no tag at all. */
async function checkForkPage(site: Page, shown: boolean): Promise<void> {
  await site.goto(`https://github.com/${FORK}`);
  const state = () => partTexts(site, 'panel', 'ro-state-part');
  await expect.poll(state).toContain(en['inject.state.inLibrary']);
  const tags = () => partTexts(site, 'panel', 'ro-tag');
  if (!shown) {
    expect(await tags()).toEqual([]);
    return;
  }
  await expect.poll(tags).toEqual([expect.stringContaining(TAG)]);
  const fromOriginal = `[data-origin='original'][title*='${ORIGINAL}']`;
  expect(await pieceMatches(site, 'panel', 'ro-tag', fromOriginal)).toBe(true);
  expect(await pieceStyle(site, 'panel', 'ro-tag', ['border-top-style'])).toEqual(['dashed']);
  await shot(site, 'fork-github-head');
}

/** The original's page on github.com: "You have a fork: ..." links to the fork, same tab. */
async function checkOriginalPage(site: Page): Promise<void> {
  await site.goto(`https://github.com/${ORIGINAL}`);
  const link = () => partTexts(site, 'panel', 'ro-state-link');
  await expect.poll(link).toEqual(['You have a fork: Behind by 2 commits']);
  const address = `a[href='https://github.com/${FORK}']:not([target])`;
  expect(await pieceMatches(site, 'panel', 'ro-state-link', address)).toBe(true);
}

/** Turns the setting on or off on the settings page, and goes back to the library. */
async function setForkTags(page: Page, on: boolean, name?: string): Promise<void> {
  await openSettings(page);
  const toggle = page.getByRole('checkbox', { name: en['settings.forks.tags'] });
  await expect(toggle).toBeChecked({ checked: !on });
  if (name !== undefined) {
    await toggle.scrollIntoViewIfNeeded();
    await shot(page, name);
  }
  await toggle.setChecked(on);
  await expect(toggle).toBeChecked({ checked: on });
  await openLibrary(page);
}

/** The same four screenshots in Hebrew, the setting on: the language is switched in settings. */
async function hebrewShots(page: Page, site: Page): Promise<void> {
  await openSettings(page);
  await page
    .getByRole('group', { name: en['settings.language'] })
    .getByText(he['settings.language.he'], { exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: he['settings.title'] })).toBeVisible();
  await page.getByRole('checkbox', { name: he['settings.forks.tags'] }).scrollIntoViewIfNeeded();
  await shot(page, 'settings-forks', 'he');

  await page.getByRole('link', { name: he['header.library'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: he['head.all.title'] })).toBeVisible();
  await page.getByRole('searchbox', { name: he['search.label'] }).fill('');
  await page
    .getByRole('region', { name: he['tags.sidebar.title'] })
    .getByRole('button', { name: new RegExp(TAG, 'u') })
    .click();
  await expect(grid(page, he).getByRole('article')).toHaveCount(2);
  await shot(page, 'library-filtered', 'he');
  await openDetails(page, FORK, he);
  await expect(details(page, he).getByText(he['tags.fromOriginal'], { exact: true })).toBeVisible();
  await detailsShot(page, 'he');

  await site.goto(`https://github.com/${FORK}`);
  const state = () => partTexts(site, 'panel', 'ro-state-part');
  await expect.poll(state).toContain(he['inject.state.inLibrary']);
  await expect
    .poll(() => partTexts(site, 'panel', 'ro-tag'))
    .toEqual([expect.stringContaining(TAG)]);
  await shot(site, 'fork-github-head', 'he');
}

test('shows the original tags on the own fork, finds it by them, and follows the setting', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  // The fork links to its original once its status came (the check runs after the full sync).
  await expect(cardOf(page, ORIGINAL)).toContainText(en['card.hasFork'], { timeout: 60_000 });

  await tagOriginal(page);
  await expectFound(page, TAG.toLowerCase(), [ORIGINAL, FORK]);
  await page.getByRole('searchbox', { name: en['search.label'] }).fill('');
  await page
    .getByRole('region', { name: en['tags.sidebar.title'] })
    .getByRole('button', { name: new RegExp(TAG, 'u') })
    .click();
  await expect(grid(page).getByRole('article')).toHaveCount(2);
  await shot(page, 'library-filtered');
  await openOriginalFromFork(page);

  const site = await context.newPage();
  await site.setViewportSize({ width: 1440, height: 900 });
  await checkForkPage(site, true);
  await checkOriginalPage(site);

  // Off: the fork no longer matches, its page draws no tag, and the link to it stays.
  await setForkTags(page, false, 'settings-forks');
  await expectFound(page, TAG.toLowerCase(), [ORIGINAL]);
  await checkForkPage(site, false);
  await checkOriginalPage(site);

  // On again: the fork matches again.
  await setForkTags(page, true);
  await expectFound(page, TAG.toLowerCase(), [ORIGINAL, FORK]);

  if (shotsFolder() !== null) {
    await hebrewShots(page, site);
  }
});
