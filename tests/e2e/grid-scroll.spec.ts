// T2.20 (NFR-04, D52, R16): 10,000 repos from the mock server, scrolled from top to bottom as
// index cards and as the compact list, with a switch between the modes. Only the visible items
// and a buffer of rows are in the DOM, and no long task over 50 ms runs while scrolling (three
// times that when CI is set, on shared runners). Review M8: the timing check is soft (runner noise),
// the DOM bounds are hard, each sample is taken after the virtualizer rendered the new range, and
// the wait before scrolling ends when the main thread is quiet, not after a fixed time. D64, review
// V: in the new look the run starts with a late follow-up, so the reminder's card, the one part
// with a backdrop blur, is drawn and scrolled within the same budget. Review AD: there the head's
// counts of five digits stay whole in their tiles, at 1280, 1024 and 320 pixels.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { setLateFollowUp } from './follow-up-steps';
import { cutNumbers } from './head-checks';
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

/** Waits until no long task ran for `quietMs` (the end-of-sync read and render are done). */
async function waitForQuiet(page: Page, quietMs = 1000, timeoutMs = 30_000): Promise<void> {
  await page.evaluate(
    async ({ quiet, timeout }) => {
      await new Promise<void>((resolve) => {
        const start = performance.now();
        let last = start;
        const observer = new PerformanceObserver((list) => {
          if (list.getEntries().length > 0) {
            last = performance.now();
          }
        });
        observer.observe({ type: 'longtask' });
        const check = (): void => {
          const now = performance.now();
          if (now - last >= quiet || now - start >= timeout) {
            observer.disconnect();
            resolve();
          } else {
            setTimeout(check, 100);
          }
        };
        check();
      });
    },
    { quiet: quietMs, timeout: timeoutMs },
  );
}

/** Scrolls the page from the top to the bottom, one window per animation frame. */
function scrollThrough(page: Page): Promise<ScrollRun> {
  return page.evaluate(async () => {
    // The virtualizer renders the new range in a task after the frame (useFlushSync: false).
    const frame = async () => {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    };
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
  look,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT, 240_000);
  // The sync status, in the header of the original look and the sidebar's foot of the new one.
  await expect(
    page.getByRole('group', { name: en['sync.label'] }).getByText(/^Synced /),
  ).toBeVisible({ timeout: 60_000 });
  if (look === 'new') {
    const sheet = await setLateFollowUp(page, 0);
    await sheet.getByRole('button', { name: en['details.close'] }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('li[aria-posinset="1"] .rn-due-panel')).toHaveCSS(
      'backdrop-filter',
      /blur/u,
    );
    await expect(page.locator('.rn-kpi > b').first()).toHaveText('10,000');
    for (const width of [1280, 1024, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await cutNumbers(page), `${String(width)} pixels`).toEqual([]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  // The library reads the table once more when the sync stops; let that settle first.
  await waitForQuiet(page);
  const starredPages = github?.requests().filter((line) => line === 'GET /user/starred');
  expect(starredPages?.length).toBeGreaterThanOrEqual(COUNT / 100);

  const cards = await scrollThrough(page);
  expect(cards.reachedEnd).toBe(true);
  expect(cards.lastIndex).toBe(COUNT - 1);
  await expect(page.locator(`[data-nav-index="${String(COUNT - 1)}"]`)).toBeAttached();
  expect(cards.maxItems).toBeLessThanOrEqual(MAX_CARDS);
  expect.soft(cards.longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);

  await page.getByRole('button', { name: en['view.compact'], exact: true }).click();
  await expect(page.getByRole('button', { name: en['view.compact'], exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const rows = await scrollThrough(page);
  expect(rows.reachedEnd).toBe(true);
  expect(rows.lastIndex).toBe(COUNT - 1);
  await expect(page.locator(`[data-nav-index="${String(COUNT - 1)}"]`)).toBeAttached();
  expect(rows.maxItems).toBeLessThanOrEqual(MAX_ROWS);
  expect.soft(rows.longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);

  await page.getByRole('button', { name: en['view.cards'], exact: true }).click();
  await expect(page.getByRole('list', { name: en['grid.label'] })).toBeVisible();
  expect(await page.locator('[data-nav-index]').count()).toBeLessThanOrEqual(MAX_CARDS);
});
