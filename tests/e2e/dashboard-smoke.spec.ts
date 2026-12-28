// T1.12, T1.17, T1.18, T2.16: a fresh profile opens the dashboard on the onboarding, in the right
// direction for Hebrew and English, writes the theme as data-theme (following the system at
// runtime), paints the highlight only for its state (the active onboarding step), and loads the
// bundled fonts without a single network request (no token, so nothing is synced).
import type { Locator, Page } from '@playwright/test';
import { en, type Messages } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import { expect, extensionPage, storedSettings, test } from './fixtures';
import { openInHebrew } from './onboarding';

const HIGHLIGHT_RGB = 'rgb(212, 255, 63)';

/** The toggle is named by its visible label first, then the explanation (WCAG 2.5.3). */
function languageToggle(page: Page, catalog: Messages): Locator {
  const name = `${catalog['language.toggle.label']} ${catalog['language.toggle.aria']}`;
  return page.getByRole('button', { name, exact: true });
}

/** Clicks the visible label of a theme option, as a user does; its radio is visually hidden. */
async function chooseTheme(
  page: Page,
  catalog: Messages,
  theme: 'light' | 'dark' | 'system',
): Promise<void> {
  const name = catalog[`theme.${theme}`];
  await page
    .getByRole('group', { name: catalog['theme.legend'] })
    .getByText(name, { exact: true })
    .click();
  await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
}

async function openDashboard(page: Page, extensionId: string): Promise<void> {
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function backgroundOf(page: Page, selector: string): Promise<string> {
  return page
    .locator(selector)
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
}

test('opens left to right in English, and right to left in Hebrew (D8)', async ({
  context,
  page,
  extensionId,
}) => {
  // The install event stored English, so no later change of the default switches this profile.
  expect(await storedSettings(context)).toMatchObject({ locale: 'en' });
  await openDashboard(page, extensionId);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('lang', 'en');
  await expect(root).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(en['onboarding.welcome.title']);

  await languageToggle(page, en).click();

  await expect(root).toHaveAttribute('lang', 'he');
  await expect(root).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(he['onboarding.welcome.title']);
});

test('writes the chosen theme as data-theme and follows the system at runtime', async ({
  page,
  extensionId,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openDashboard(page, extensionId);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');

  await chooseTheme(page, en, 'light');
  await expect(root).toHaveAttribute('data-theme', 'light');

  await chooseTheme(page, en, 'dark');
  await expect(root).toHaveAttribute('data-theme', 'dark');

  await chooseTheme(page, en, 'system');
  await expect(root).toHaveAttribute('data-theme', 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
});

test('loads the bundled fonts from the extension and sends nothing to the network', async ({
  context,
  page,
  extensionId,
}) => {
  let requests: readonly string[] = [];
  context.on('request', (request) => {
    requests = [...requests, request.url()];
  });
  // Chrome reports a CSP violation (D54) as a console error.
  let errors: readonly string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors = [...errors, message.text()];
    }
  });

  // D8: a fresh profile opens in English; the Hebrew faces load once the page speaks Hebrew.
  await openInHebrew(page, extensionId);
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((face) => face.status === 'loaded')
      .map((face) => face.family.replace(/["']/g, ''));
  });
  const rendered = await page.evaluate(() => ({
    hebrewDisplay: document.fonts.check("400 44px 'Secular One'", 'הריפוזיטוריז'),
    hebrewText: document.fonts.check("400 15px 'Heebo'", 'כוכבים'),
    latinText: document.fonts.check("800 14px 'Heebo'", 'EN'),
    identifier: document.fonts.check("700 13px 'Space Mono'", '123'),
  }));

  // Chrome sets its own body font on extension pages; theme.css must win over it.
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^Heebo,/);
  expect(new Set(loaded)).toEqual(new Set(['Heebo', 'Secular One', 'Space Mono']));
  expect(rendered).toEqual({
    hebrewDisplay: true,
    hebrewText: true,
    latinText: true,
    identifier: true,
  });
  expect(requests.filter((url) => !url.startsWith(`chrome-extension://${extensionId}/`))).toEqual(
    [],
  );
  expect(requests.some((url) => url.endsWith('.woff2'))).toBe(true);
  expect(errors).toEqual([]);
});

test('paints the highlight for the active onboarding step only', async ({
  page,
  extensionId,
}, testInfo) => {
  await openDashboard(page, extensionId);
  const shots = [
    ['he', 'light'],
    ['he', 'dark'],
    ['en', 'dark'],
    ['en', 'light'],
  ] as const;

  for (const [locale, theme] of shots) {
    if ((await page.locator('html').getAttribute('lang')) !== locale) {
      await languageToggle(page, locale === 'en' ? he : en).click();
    }
    await chooseTheme(page, locale === 'en' ? en : he, theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

    expect(await backgroundOf(page, '[data-state="active"][data-hl="active"]')).toBe(HIGHLIGHT_RGB);
    expect(await backgroundOf(page, 'li[data-hl="active"]:not([data-state])')).not.toBe(
      HIGHLIGHT_RGB,
    );
    await page.screenshot({
      path: testInfo.outputPath(`onboarding-${locale}-${theme}.png`),
      fullPage: true,
    });
  }
});
