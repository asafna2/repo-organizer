// D64 (S4, N8, N12): the library in the new look against the local mock server, in Hebrew and in
// English: the document's language and direction with no sideways scroll, the sidebar at the
// start of the line, every control of the new look's own parts a target of at least 44 by 44
// pixels (a control drawn smaller takes the rest around it), and the keyboard across the cards
// into the details sheet and back.
import type { Locator, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import { expectDocument } from './direction-checks';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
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

interface Miss {
  readonly control: string;
  readonly point: string;
}

/**
 * The controls of the new look's own parts (today's parts in the bridge keep their own sizes)
 * whose target is under 44 by 44 pixels: a press 21 pixels from the centre, each way, must still
 * land on the control. A smaller drawing takes the rest with padding or a pseudo-element. A
 * control under another part (the details over a card) or cut by a scrolling box is not measured.
 */
function smallTargets(page: Page, scope = '.rn-page'): Promise<readonly Miss[]> {
  return page.evaluate((within) => {
    const selector = 'button, a[href], input:not([type="checkbox"]), select, [role="checkbox"]';
    const controls = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (control) =>
        control.closest(within) !== null &&
        control.closest('.rn-bridge') === null &&
        !control.classList.contains('sr-only'),
    );
    const lands = (control: HTMLElement, x: number, y: number): boolean => {
      const hit = document.elementFromPoint(x, y);
      const owner = hit?.closest(selector) ?? hit?.closest('label')?.querySelector(selector);
      return owner === control || (hit !== null && control.contains(hit));
    };
    // The square of 44 pixels around the centre fits in the window and in every box that clips.
    const fits = (control: HTMLElement, x: number, y: number): boolean => {
      const boxes = [document.documentElement];
      const clips = (node: HTMLElement | null): readonly HTMLElement[] => {
        if (node === null) {
          return boxes;
        }
        const style = getComputedStyle(node);
        const clipping = style.overflowX !== 'visible' || style.overflowY !== 'visible';
        return clipping ? [node, ...clips(node.parentElement)] : clips(node.parentElement);
      };
      return clips(control.parentElement).every((node) => {
        const box = node === document.documentElement ? null : node.getBoundingClientRect();
        const top = box?.top ?? 0;
        const left = box?.left ?? 0;
        const bottom = box?.bottom ?? window.innerHeight;
        const right = box?.right ?? window.innerWidth;
        return x - 22 >= left && x + 22 <= right && y - 22 >= top && y + 22 <= bottom;
      });
    };
    const missesOf = (control: HTMLElement): readonly Miss[] => {
      const box = control.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (box.width === 0 || !fits(control, x, y) || !lands(control, x, y)) {
        return [];
      }
      const points: readonly (readonly [string, number, number])[] = [
        ['start', x - 21, y],
        ['end', x + 21, y],
        ['top', x, y - 21],
        ['bottom', x, y + 21],
      ];
      const label = (control.getAttribute('aria-label') ?? control.textContent).trim();
      return points.flatMap(([point, px, py]) =>
        lands(control, px, py)
          ? []
          : [{ control: `${control.tagName} ${label.slice(0, 40)}`, point }],
      );
    };
    return controls.flatMap(missesOf);
  }, scope);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error('No box.');
  }
  return box;
}

test('draws the library right to left in Hebrew, every control a full target', async ({
  page,
  extensionId,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectMockToken(page, extensionId, 'he');
  await expect(page.locator('.rn-card')).toHaveCount(COUNT, { timeout: 60_000 });
  await expect(page.locator('html')).toHaveAttribute('data-look', 'new');
  await expectDocument(page, 'he', 'the library in the new look');

  const sidebar = await boxOf(page.getByRole('complementary', { name: he['sidebar.label'] }));
  const main = await boxOf(page.locator('main.rn-main'));
  expect(sidebar.x).toBeGreaterThan(main.x);
  expect(await smallTargets(page)).toEqual([]);

  await page.getByRole('button', { name: he['look.menu.label'] }).click();
  await expect(page.getByRole('menu', { name: he['look.menu.label'] })).toBeVisible();
  expect(await smallTargets(page, '.rn-menu')).toEqual([]);
});

test('moves across the cards with the keyboard into the details and back', async ({
  page,
  extensionId,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const first = page.locator('[data-nav-index="0"]');
  await first.focus();

  await page.keyboard.press('ArrowDown');
  const below = page.locator('[data-nav-index="3"]');
  await expect(below).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-nav-index="4"]')).toBeFocused();

  await page.keyboard.press('Enter');
  const sheet = page.getByRole('complementary', { name: en['details.label'] });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { level: 2 })).toBeFocused();
  expect(await smallTargets(page)).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.locator('[data-nav-index="4"]')).toBeFocused();
});

test('draws the library left to right in English', async ({ page, extensionId }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await expect(page.locator('.rn-card')).toHaveCount(COUNT);
  await expectDocument(page, 'en', 'the library in the new look');

  const sidebar = await boxOf(page.getByRole('complementary', { name: en['sidebar.label'] }));
  const main = await boxOf(page.locator('main.rn-main'));
  expect(sidebar.x).toBeLessThan(main.x);
  expect(await smallTargets(page)).toEqual([]);
});
