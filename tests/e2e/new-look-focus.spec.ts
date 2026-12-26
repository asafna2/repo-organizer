// D64, the second fix round, against the local mock server. Review W: under 1100 pixels the
// notice of a route to a repository the library does not have is a modal that Escape and the
// backdrop close by leaving the route, with nothing left inert and the focus on a card in view.
// X: at 1280 pixels the reminder's button keeps the focus while the grid loses a column beside
// the details and gains it back. Y: in selection mode a press on the reminder's select box selects
// it, and the open reminder with the focus shows its ink ring and the focus ring outside it. AE:
// the sync dot turns vermilion after a failed sync, and the sidebar's Lists action reads as a
// link that the pointer underlines. The third round, AF: under 1100 pixels a save from "Save a repo"
// opens the details behind its dialog as the modal, and Escape there closes the dialog only.
import type { Locator, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { setLateFollowUp } from './follow-up-steps';
import { SAVABLE_REPOS, startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 7, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error('No box.');
  }
  return box;
}

/** Two frames: the grid has measured its new width and drawn the cards again. */
function twoFrames(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

/** The library with a late follow-up on its fourth card, which comes first as the reminder. */
async function openWithReminder(page: Page, extensionId: string): Promise<Locator> {
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const sheet = await setLateFollowUp(page, 3);
  await sheet.getByRole('button', { name: en['details.close'] }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('li[aria-posinset="1"] .rn-due')).toBeVisible();
  return sheet;
}

test('closes the notice of a repository the library lacks, under 1100 pixels (review W)', async ({
  page,
  extensionId,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const notice = page.getByRole('heading', { name: /nobody\/absent/u });
  const open = async (): Promise<void> => {
    await page.evaluate(() => {
      window.location.assign('#/repo/nobody/absent');
    });
    await expect(notice).toBeVisible();
    await expect(page.locator('main.rn-main')).toHaveAttribute('inert', '');
  };
  const expectClosed = async (): Promise<void> => {
    await expect(notice).toBeHidden();
    await expect(page).toHaveURL(/#\/$/u);
    await expect(page.locator('[inert]')).toHaveCount(0);
    await expect(page.locator('.rn-sheet-backdrop')).toHaveCount(0);
    const focused = page.locator(':focus');
    await expect(focused).toHaveAttribute('data-nav-index', /^\d+$/u);
    await expect(focused).toBeInViewport();
  };

  await open();
  await expect(
    page.getByRole('button', { name: en['look.dialog.close'], exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expectClosed();

  // A press on the backdrop, beside the notice at the window's end.
  await open();
  const sheet = await boxOf(page.locator('.rn-sheet'));
  await page.mouse.click(sheet.x > 512 ? 40 : 984, 400);
  await expectClosed();
});

test('leaves Escape in "Save a repo" to its dialog over the details it opened (review AF)', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1024, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const dialog = page.getByRole('dialog', { name: en['saved.add.title'] });
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const save = async (fullName: string): Promise<void> => {
    await page.getByRole('button', { name: en['look.bar.add'], exact: true }).click();
    const field = dialog.getByRole('textbox', { name: en['saved.add.label'] });
    await field.fill(fullName);
    await field.press('Enter');
    await expect(details).toBeVisible();
    await expect(page.locator('main.rn-main')).toHaveAttribute('inert', '');
    await expect(dialog).toBeVisible();
    await expect(field).toBeFocused();
  };

  // Escape in the dialog's field closes the dialog, and the details stay; Escape again closes them.
  await save(SAVABLE_REPOS[0]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(details).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  await expect(page.locator('[inert]')).toHaveCount(0);

  // So with the focus on the page's body, as a press on the dialog's text leaves it.
  await save(SAVABLE_REPOS[1]);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(details).toBeVisible();
});

test('keeps the focus on the reminder as the grid loses a column and gains it back (review X)', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const sheet = await openWithReminder(page, extensionId);
  const reminder = page.locator('[data-nav-index="0"]');
  await reminder.focus();

  // Beside the details the grid has one column, and the reminder is a card like the others.
  await page.keyboard.press('Enter');
  await expect(sheet).toBeVisible();
  await expect(page.locator('.rn-due')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // The grid widens and the reminder spans two columns again; its button keeps the focus.
  await expect(page.locator('li[aria-posinset="1"] .rn-due')).toBeVisible();
  await twoFrames(page);
  await expect(reminder).toBeFocused();
});

test('selects the reminder from its select box, and shows both rings on it (review Y)', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const sheet = await openWithReminder(page, extensionId);
  const first = page.locator('li[aria-posinset="1"]');

  // Open, then reached with the arrows: the ink ring on the card, the focus ring outside it.
  await page.locator('[data-nav-index="0"]').click({ position: { x: 240, y: 90 } });
  await expect(sheet).toBeVisible();
  await expect(first.locator('.rn-due')).toBeVisible();
  await page.locator('[data-nav-index="1"]').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-nav-index="0"]')).toBeFocused();
  const rings = await first.evaluate((item) => {
    const ring = getComputedStyle(item, '::before');
    const card = item.querySelector('.rn-card');
    const ink = card === null ? null : getComputedStyle(card);
    return {
      ring: [ring.content, ring.zIndex, ring.top, ring.borderTopWidth, ring.borderTopStyle],
      ink: [ink?.outlineStyle, ink?.outlineWidth, ink?.outlineOffset],
    };
  });
  expect(rings).toEqual({
    ring: ['""', '1', '-9px', '2px', 'solid'],
    ink: ['solid', '2px', '3px'],
  });
  await sheet.getByRole('button', { name: en['details.close'] }).click();
  await expect(sheet).toBeHidden();

  // In selection mode a press on its select box selects it and opens nothing.
  await page.getByRole('button', { name: en['bulk.mode'], exact: true }).click();
  const box = first.getByRole('checkbox');
  await box.click();
  await expect(box).toHaveAttribute('aria-checked', 'true');
  await expect(sheet).toBeHidden();
});

test('turns the sync dot vermilion after a failed sync, the Lists action a link (review AE)', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const sync = page.getByRole('group', { name: en['sync.label'] });
  await expect(sync.getByText(/^Synced /u)).toBeVisible({ timeout: 60_000 });
  const dot = sync.locator('.rn-dot');
  await expect(dot).toHaveCSS('background-color', 'rgb(17, 144, 93)');

  // Review U's link: weight 500 and no underline at rest, underlined under the pointer.
  const lists = page.getByRole('button', { name: en['lists.import.action'] });
  await lists.scrollIntoViewIfNeeded();
  await expect(lists).toHaveCSS('font-weight', '500');
  await expect(lists).toHaveCSS('text-decoration-line', 'none');
  await lists.hover();
  await expect(lists).toHaveCSS('text-decoration-line', 'underline');

  // The server goes away: the next sync fails, and the dot says so in the accent.
  await github?.close();
  try {
    await sync.getByRole('button', { name: en['sync.now'] }).click();
    await expect(dot).toHaveCSS('background-color', 'rgb(240, 68, 31)', { timeout: 60_000 });
  } finally {
    github = await startMockGitHub(DATASET);
  }
});
