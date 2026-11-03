// T2.20 (NFR-04, D52, R16): 10,000 repos from the mock server, scrolled from top to bottom as
// index cards and as the compact list, with a switch between the modes. Only the visible items
// and a buffer of rows are in the DOM, and no long task over 50 ms runs while scrolling (three
// times that when CI is set, on shared runners).
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const COUNT = 10_000;
const LONG_TASK_LIMIT_MS = process.env.CI === undefined ? 50 : 150;
// 1280 x 800: three card columns and up to four visible rows of cards, plus two rows of buffer
// on each side; about sixteen visible rows of the compact list, plus ten on each side.
const MAX_CARDS = 30;
const MAX_ROWS = 40;

interface ScrollRun {
  readonly steps: number;
  readonly reachedEnd: boolean;
  /** The most items with a focus target that were in the DOM at once. */
  readonly maxItems: number;
  /** The highest item index rendered on the way down. */
  readonly lastIndex: number;
  /** Durations of the long tasks observed while scrolling. */
  readonly longTasks: readonly number[];
}

/** Scrolls the page from the top to the bottom, one window per animation frame. */
function scrollThrough(page: Page): Promise<ScrollRun> {
  return page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    let longTasks: readonly number[] = [];
    const observer = new PerformanceObserver((list) => {
      longTasks = [...longTasks, ...list.getEntries().map((entry) => entry.duration)];
    });
    observer.observe({ type: 'longtask' });
    window.scrollTo(0, 0);
    await frame();
    const atEnd = () =>
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let steps = 0;
    let maxItems = 0;
    let lastIndex = 0;
    while (!atEnd() && steps < 10_000) {
      window.scrollBy(0, window.innerHeight);
      await frame();
      const items = Array.from(document.querySelectorAll('[data-nav-index]'));
      maxItems = Math.max(maxItems, items.length);
      lastIndex = Math.max(
        lastIndex,
        ...items.map((item) => Number(item.getAttribute('data-nav-index'))),
      );
      steps += 1;
    }
    await frame();
    await frame();
    longTasks = [...longTasks, ...observer.takeRecords().map((entry) => entry.duration)];
    observer.disconnect();
    return { steps, reachedEnd: atEnd(), maxItems, lastIndex, longTasks };
  });
}

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub({ starred: COUNT, owned: 0 });
});

test.afterAll(async () => {
  await github?.close();
});

test('scrolls 10,000 repos as cards and as a compact list, light on the DOM and the main thread', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT, 240_000);
  await expect(page.getByRole('status').first()).toHaveText(/^Synced /, { timeout: 60_000 });
  // The library reads the table once more when the sync stops; let that settle first.
  await page.waitForTimeout(1500);

  const cards = await scrollThrough(page);
  expect(cards.reachedEnd).toBe(true);
  expect(cards.lastIndex).toBe(COUNT - 1);
  expect(cards.maxItems).toBeLessThanOrEqual(MAX_CARDS);
  expect(cards.longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);

  await page.getByRole('button', { name: en['view.compact'] }).click();
  await expect(page.getByRole('button', { name: en['view.compact'] })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const rows = await scrollThrough(page);
  expect(rows.reachedEnd).toBe(true);
  expect(rows.lastIndex).toBe(COUNT - 1);
  expect(rows.maxItems).toBeLessThanOrEqual(MAX_ROWS);
  expect(rows.longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);

  await page.getByRole('button', { name: en['view.cards'] }).click();
  await expect(page.getByRole('list', { name: en['grid.label'] })).toBeVisible();
  expect(await page.locator('[data-nav-index]').count()).toBeLessThanOrEqual(MAX_CARDS);
});
