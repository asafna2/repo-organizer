// D64 (the new look, first slice): the look is a setting of this device, `look` in settings.v1.
// Each extension page carries it as data-look on <html>: theme-boot.js writes it from the
// localStorage mirror before the page's own script runs, so a later visit is in its look from the
// first paint, and a fresh profile is in the new look. No style reads data-look in this slice yet.
import type { Page } from '@playwright/test';
import { expect, extensionPage, test } from './fixtures';

interface LookRecord {
  roLooks?: readonly (string | null)[];
}

/** Records each value data-look takes on <html>, from before the first script of the page. */
async function recordLooks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const scope = globalThis as unknown as LookRecord;
    // eslint-disable-next-line functional/immutable-data -- the page's record for the spec.
    scope.roLooks = [];
    new MutationObserver((records) => {
      const values = records.map((record) => (record.target as Element).getAttribute('data-look'));
      // eslint-disable-next-line functional/immutable-data -- the page's record for the spec.
      scope.roLooks = [...(scope.roLooks ?? []), ...values];
    }).observe(document, { attributes: true, attributeFilter: ['data-look'], subtree: true });
  });
}

/** The values data-look took, each run of the same value once. */
async function looksOf(page: Page): Promise<readonly (string | null)[]> {
  const values = await page.evaluate(() => (globalThis as unknown as LookRecord).roLooks ?? []);
  return values.filter((value, index) => index === 0 || value !== values[index - 1]);
}

async function openDashboard(page: Page, extensionId: string): Promise<void> {
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.describe('a fresh profile', () => {
  test.use({ look: 'new' });

  test('opens in the new look, written before the page script ran', async ({
    page,
    extensionId,
  }) => {
    await recordLooks(page);

    await openDashboard(page, extensionId);

    await expect(page.locator('html')).toHaveAttribute('data-look', 'new');
    expect(await looksOf(page)).toEqual(['new']);
  });
});

test('keeps the original look, once stored, from the first paint of every later visit', async ({
  page,
  extensionId,
}) => {
  await openDashboard(page, extensionId);
  await expect(page.locator('html')).toHaveAttribute('data-look', 'original');
  await recordLooks(page);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  expect(await looksOf(page)).toEqual(['original']);
  await page.goto(extensionPage(extensionId, '/options.html'));
  await expect(page.locator('html')).toHaveAttribute('data-look', 'original');
  expect(await looksOf(page)).toEqual(['original']);
});
