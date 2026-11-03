// Review H1, H2 and M3 (T2.18): after the library is scrolled far down, the details pane of an
// opened card is in view, beside the list in a wide window and over it in a narrow one; it takes
// the focus and gives it back to the card on Escape; and Tab reaches the list again after the
// focus left it.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const COUNT = 300;
/** A row of cards: the card and the gap below it (grid-layout.ts). */
const CARD_ROW = 292 + 18;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub({ starred: COUNT, owned: 0 });
});

test.afterAll(async () => {
  await github?.close();
});

/** Scrolls to card row `row` and returns the index of the first card fully in the viewport. */
async function cardInViewAtRow(page: Page, row: number): Promise<string> {
  const index = await page.evaluate(async (top) => {
    window.scrollTo(0, top);
    await new Promise((resolve) => {
      requestAnimationFrame(() => {
        setTimeout(resolve, 0);
      });
    });
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-nav-index]'));
    const inView = cards.find((card) => {
      const box = card.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= window.innerHeight;
    });
    return inView?.dataset.navIndex ?? null;
  }, row * CARD_ROW);
  expect(index).not.toBeNull();
  return index ?? '';
}

async function openAndCloseAtRow(page: Page, row: number): Promise<string> {
  const index = await cardInViewAtRow(page, row);
  const card = page.locator(`[data-nav-index="${index}"]`);
  await card.click();

  const details = page.getByRole('complementary', { name: en['details.label'] });
  const heading = details.getByRole('heading');
  await expect(heading).toBeInViewport();
  await expect(heading).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(card).toBeFocused();
  return index;
}

test('keeps the details of a card opened far down the list in view, wide and narrow', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);

  await openAndCloseAtRow(page, 50);

  await page.setViewportSize({ width: 1000, height: 800 });
  const index = await openAndCloseAtRow(page, 60);

  // Review H2: the card keeps its place in the tab order after the focus leaves the list.
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('[data-nav-index]:focus')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.locator(`[data-nav-index="${index}"]`)).toBeFocused();
});
