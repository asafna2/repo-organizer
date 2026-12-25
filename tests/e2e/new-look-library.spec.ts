// D64 (S4, N8, N12): the library in the new look against the local mock server, in Hebrew and in
// English: the document's language and direction with no sideways scroll, the sidebar at the
// start of the line, every control of the new look's own parts a target of at least 44 by 44
// pixels (a control drawn smaller takes the rest around it), and the keyboard across the cards
// into the details sheet and back. S5: a late follow-up's repository first, across two columns,
// with its own actions, and the quick actions of the other cards on the pointer and on the focus;
// beside the details the filter bar keeps one line at 1440 pixels in both languages. The fix
// round: the head's numbers stay whole on a narrower window (review D), a row the arrows reach
// stays above the fade at the window's foot (F), and under 1100 pixels the details are a modal
// that keeps the keyboard off the cards under them (G).
import type { Locator, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import { expectDocument } from './direction-checks';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 7, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const DAY = 24 * 60 * 60_000;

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

/** `YYYY-MM-DD` of a local day: the browser reads the date field in the same zone. */
function localDate(epochMs: number): string {
  const date = new Date(epochMs);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Opens the card at `index` and gives it a follow-up at noon three days ago: late at once. */
async function setLateFollowUp(page: Page, index: number): Promise<Locator> {
  await page.locator(`[data-nav-index="${String(index)}"]`).click();
  const sheet = page.getByRole('complementary', { name: en['details.label'] });
  const section = sheet.getByRole('region', { name: en['followUps.section.title'] });
  await section.getByLabel(en['followUps.picker.reason']).fill('Check the release notes');
  await section.getByLabel(en['followUps.picker.date']).fill(localDate(Date.now() - 3 * DAY));
  await section.getByLabel(en['followUps.picker.time']).fill('12:00');
  await section.getByRole('button', { name: en['followUps.picker.set'] }).click();
  return sheet;
}

/** The lines the filter bar takes; beside the details it keeps one at 1440 pixels (round 25). */
function barLines(page: Page): Promise<number> {
  return page.locator('.rn-bar').evaluate((bar) => {
    const tops = Array.from(bar.children)
      .map((child) => child.getBoundingClientRect())
      .filter((box) => box.height > 0)
      .map((box) => Math.round(box.top));
    return new Set(tops).size;
  });
}

/** The head's numbers cut at the panel's sides, or wider than their tile (review D). */
function cutNumbers(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const main = document.querySelector('main.rn-main')?.getBoundingClientRect();
    if (main === undefined) {
      return ['no panel'];
    }
    const parts = Array.from(document.querySelectorAll<HTMLElement>('.rn-kpi, .rn-kpi-go'));
    return parts.flatMap((part) => {
      const box = part.getBoundingClientRect();
      const out = box.left < main.left || box.right > main.right;
      const over = part.scrollWidth > part.clientWidth + 1;
      return out || over ? [`${part.className}: ${part.textContent.trim().slice(0, 30)}`] : [];
    });
  });
}

/** Whether the focus is in the sidebar or the panel, under the details when they are a modal. */
function focusBehind(page: Page): Promise<boolean> {
  return page.evaluate(() => (document.activeElement?.closest('main, .rn-side') ?? null) !== null);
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

  await page.keyboard.press('Escape');
  await page.locator('[data-nav-index="0"]').click();
  await expect(page.getByRole('complementary', { name: he['details.label'] })).toBeVisible();
  expect(await barLines(page)).toBe(1);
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

test('puts a late follow-up first across two columns, the quick actions on the focus', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const sheet = await setLateFollowUp(page, 3);

  const due = page.locator('li[aria-posinset="1"] .rn-due');
  await expect(due).toBeVisible();
  await expect(due.getByText('Check the release notes')).toBeVisible();
  expect(await barLines(page)).toBe(1);
  // One white button on a screen: with the details open, theirs; the reminder's turns to glass.
  const open = due.getByRole('link', { name: new RegExp(en['details.openGitHub'], 'u') });
  await expect(open).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.1)');
  await sheet.getByRole('button', { name: en['details.close'] }).click();
  await expect(sheet).toBeHidden();
  await expect(open).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const first = await boxOf(page.locator('li[aria-posinset="1"]'));
  const second = await boxOf(page.locator('li[aria-posinset="2"]'));
  expect(first.width).toBeGreaterThan(1.9 * second.width);
  expect(await smallTargets(page)).toEqual([]);

  // The quick actions show on the pointer and on the focus, and the keyboard reaches them.
  const actions = (position: number) =>
    page.locator(`li[aria-posinset="${String(position)}"]`).getByRole('group');
  await expect(actions(3)).toBeHidden();
  await page.locator('li[aria-posinset="3"]').hover();
  await expect(actions(3)).toBeVisible();
  await page.mouse.move(0, 0);
  await page.locator('[data-nav-index="1"]').focus();
  await expect(actions(2)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(actions(2).getByRole('link')).toBeFocused();
  expect(await smallTargets(page, 'li[aria-posinset="2"] .rn-qa')).toEqual([]);

  // "Done" takes the reminder away; the focus goes to the card in its place.
  await due.getByRole('button', { name: en['followUps.done'] }).click();
  await expect(page.locator('.rn-due')).toHaveCount(0);
  await expect(page.locator('[data-nav-index="0"]')).toBeFocused();
});

test('keeps the head numbers whole on a narrower window (review D)', async ({
  page,
  extensionId,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await connectMockToken(page, extensionId, 'he');
  await expect(page.locator('.rn-card')).toHaveCount(COUNT, { timeout: 60_000 });
  await expect(page.locator('.rn-kpi')).toHaveCount(3);
  expect(await cutNumbers(page)).toEqual([]);

  await page.setViewportSize({ width: 960, height: 800 });
  expect(await cutNumbers(page)).toEqual([]);
  const triage = page.getByRole('button', { name: he['triage.start'] });
  await expect(triage).toBeInViewport({ ratio: 1 });
});

test('keeps the row the arrows reach above the fade, and the details a modal under 1100px', async ({
  page,
  extensionId,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await page.locator('[data-nav-index="0"]').focus();

  // Two columns: three rows down is the last card, which ends above the fade of 64 pixels.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const last = page.locator('[data-nav-index="6"]');
  await expect(last).toBeFocused();
  await expect
    .poll(async () => (await boxOf(last)).y + (await boxOf(last)).height)
    .toBeLessThan(800 - 64);

  await page.keyboard.press('Enter');
  const sheet = page.getByRole('complementary', { name: en['details.label'] });
  const heading = sheet.getByRole('heading', { level: 2 });
  await expect(heading).toBeFocused();
  await expect(page.locator('main.rn-main')).toHaveAttribute('inert', '');
  for (const step of [1, 2, 3]) {
    await page.keyboard.press('Shift+Tab');
    expect(await focusBehind(page), `Shift+Tab ${String(step)}`).toBe(false);
  }
  await heading.focus();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(last).toBeFocused();
  await expect(page.locator('main.rn-main')).not.toHaveAttribute('inert');
});
