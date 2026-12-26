// Round 26 (S17) and round 27: the tags' shelf at the top of the library in the new look, against
// the local mock server. Every tag is in view under the head and none in the sidebar, each a full
// target; a press shows the tag's repositories and a second press the library again. From 25
// tags the field of the shelf's head narrows them as one types, and Enter picks the first one
// left, after which every tag is in view again, that one pressed. Beside the details such a
// shelf keeps a few rows and scrolls, every target and focus ring inside its box.
import type { BrowserContext, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { starredItemJson } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { seedOrganized } from './seed-user-data';
import { smallTargets } from './target-checks';

const DATASET = { starred: 7, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
/** Thirteen tags on each of two repositories: 26, one more than the field needs. */
const FIRST = Array.from({ length: 13 }, (_, index) => `alpha-${String(index)}`);
const SECOND = Array.from({ length: 13 }, (_, index) => `beta-${String(index)}`);

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

const shelfOf = (page: Page) =>
  page.getByRole('main').getByRole('region', { name: en['tags.sidebar.title'] });
const tagsOf = (page: Page) =>
  shelfOf(page).getByRole('toolbar', { name: en['look.shelf.group'] }).getByRole('button');
const tagNamed = (page: Page, name: string) =>
  shelfOf(page).getByRole('button', { name: new RegExp(`^${name} \\d+$`, 'u') });

/** The library in English with 26 tags, thirteen on each of two repositories. */
async function showTags(page: Page, context: BrowserContext, extensionId: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('No service worker.');
  }
  const names = [starredItemJson(0).repo.full_name, starredItemJson(1).repo.full_name];
  await seedOrganized(worker, { fullName: names[0] ?? '', folders: [], tags: FIRST, note: null });
  await seedOrganized(worker, { fullName: names[1] ?? '', folders: [], tags: SECOND, note: null });
  await page.reload();
  await expect(tagsOf(page)).toHaveCount(FIRST.length + SECOND.length);
}

test('shows every tag at the top, filters by one, and finds one in a long shelf', async ({
  page,
  context,
  extensionId,
}) => {
  await showTags(page, context, extensionId);

  await expect(tagsOf(page).last()).toBeInViewport();
  const sidebar = page.getByRole('complementary', { name: en['sidebar.label'] });
  await expect(sidebar.getByRole('region', { name: en['tags.sidebar.title'] })).toHaveCount(0);
  expect(await smallTargets(page, '.rn-shelf')).toEqual([]);

  await tagNamed(page, 'alpha-0').click();
  await expect(page.locator('.rn-card')).toHaveCount(1);
  await expect(tagNamed(page, 'alpha-0')).toHaveAttribute('aria-pressed', 'true');
  // The clear of the tag filter is in the head now; every control of the shelf is a full target.
  await expect(shelfOf(page).getByRole('button', { name: en['tags.sidebar.clear'] })).toBeVisible();
  expect(await smallTargets(page, '.rn-shelf')).toEqual([]);
  await tagNamed(page, 'alpha-0').click();
  await expect(page.locator('.rn-card')).toHaveCount(COUNT);

  const find = shelfOf(page).getByRole('searchbox', { name: en['look.shelf.find'] });
  await find.fill('BETA-1');
  await expect(tagsOf(page)).toHaveCount(4);
  expect(await smallTargets(page, '.rn-shelf')).toEqual([]);
  // The count reads how many are left of all (the numbers in bidi isolates).
  await expect(shelfOf(page).locator('.rn-shelf-total')).toHaveText(/^\D*4\D+of\D+26\D*$/u);
  await find.press('Enter');

  await expect(page.locator('.rn-card')).toHaveCount(1);
  await expect(find).toHaveValue('');
  await expect(tagsOf(page)).toHaveCount(FIRST.length + SECOND.length);
  await expect(tagNamed(page, 'beta-1')).toHaveAttribute('aria-pressed', 'true');
});

test('keeps a long shelf to a few rows beside the details, every ring inside', async ({
  page,
  context,
  extensionId,
}) => {
  await showTags(page, context, extensionId);
  await page.locator('.rn-grid li > button[data-nav-index]').first().click();

  const list = page.locator('.rn-shelf-capped .rn-shelf-list');
  await expect(list).toBeVisible();
  const size = await list.evaluate((box) => ({ shown: box.clientHeight, whole: box.scrollHeight }));
  expect(size.shown).toBeLessThanOrEqual(220);
  expect(size.whole).toBeGreaterThan(size.shown);
  // Home from a tag focuses the first one by the keyboard: its ring stays inside the box.
  await tagsOf(page).nth(1).focus();
  await page.keyboard.press('Home');
  await expect(tagsOf(page).first()).toBeFocused();
  const room = await list.evaluate((box) => {
    const chip = document.activeElement;
    if (!(chip instanceof HTMLElement) || !chip.matches(':focus-visible')) {
      return null;
    }
    const style = getComputedStyle(chip);
    const ring = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset);
    const outer = box.getBoundingClientRect();
    const rect = chip.getBoundingClientRect();
    return { ring, top: rect.top - ring - outer.top, start: rect.left - ring - outer.left };
  });
  expect(room?.ring).toBeGreaterThan(0);
  expect(room?.top).toBeGreaterThan(-0.5);
  expect(room?.start).toBeGreaterThan(-0.5);
  expect(await smallTargets(page, '.rn-shelf')).toEqual([]);
});
