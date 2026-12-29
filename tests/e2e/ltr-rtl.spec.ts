// T7.28 (FR-16, R35, D53) against the local mock server and the github-dom fixtures: every surface
// in English and in Hebrew, one extension launch per language. A fresh profile opens in English
// (D8); the Hebrew run switches once at the onboarding, and the setting carries to the popup and to the
// injected UI. On each extension page: `lang` and `dir` on the document, no Hebrew letter in the
// English UI outside user data and the elements marked Hebrew, no sideways scroll, and each
// directional icon pointing the way the reading direction asks (forward to its end, back to its
// start; "back to the library" in the settings header points back, like the triage's). The
// injected badges, toolbar and panel (closed and open) are checked for `lang` and `dir` on their
// frame in the shadow root while GitHub's own page keeps its own, for their arrows, for Hebrew
// letters in English, and for the page's width. The context menu's title is checked in T7.18.
import type { BrowserContext, Page } from '@playwright/test';
import { en, type Messages } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import type { Locale } from '../../src/shared/i18n/locale';
import { createTranslator } from '../../src/shared/i18n/translate';
import {
  clickButton,
  pieceArrows,
  pieceBox,
  pieceFrames,
  piecesInHebrew,
  pieceTextBox,
} from './closed-shadow';
import { arrowOf, expectDocument, pointing, sideOf, sidewaysScroll } from './direction-checks';
import { expect, extensionPage, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { MOCK_TOKEN, startMockGitHub, type MockGitHub } from './mock-github-server';
import { TEAM_OWNER } from './mock-data';

const DATASET = { starred: 3, owned: 1, team: 4 };
const COUNT = DATASET.starred + DATASET.owned;
const CATALOGS: Readonly<Record<Locale, Messages>> = { en, he };
const STARS = 'https://github.com/example-user?tab=stars';
const REPO_NAME = 'example-org/atlas-00000';
const REPO = `https://github.com/${REPO_NAME}`;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** The stars tab and a repository page of the mock library, as in injections.spec.ts. */
function pageFor(url: URL): string | null {
  if (url.pathname === '/example-user' && url.searchParams.get('tab') === 'stars') {
    return renamed(fixture('stars-tab'), {
      'violet-org/boysenberry-repo': REPO_NAME,
      'example-user/Spoon-Knife': 'example-org/beacon-00001',
    });
  }
  return url.pathname === `/${REPO_NAME}`
    ? renamed(fixture('repo-page'), { 'example-user/Hello-World': REPO_NAME })
    : null;
}

interface Run {
  readonly page: Page;
  readonly locale: Locale;
  readonly c: Messages;
  readonly t: ReturnType<typeof createTranslator>;
}

/** The onboarding in the run's language, then the token, the first sync and the library. */
async function onboard(run: Run, extensionId: string): Promise<void> {
  const { page, locale, c } = run;
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  // D8: a fresh profile opens in English (the HTML's own lang says nothing before the settings load).
  await expect(
    page.getByRole('heading', { level: 1, name: en['onboarding.welcome.title'] }),
  ).toBeVisible();
  if (locale === 'he') {
    const toggle = `${en['language.toggle.label']} ${en['language.toggle.aria']}`;
    await page.getByRole('button', { name: toggle, exact: true }).click();
  }
  await expect(
    page.getByRole('heading', { level: 1, name: c['onboarding.welcome.title'] }),
  ).toBeVisible();
  await expectDocument(page, locale, 'onboarding');
  await page.getByRole('button', { name: c['onboarding.start'] }).click();
  const next = page.getByRole('button', { name: c['onboarding.continue'] });
  expect(await arrowOf(next), 'the onboarding goes forward').toBe(sideOf(locale, 'end'));
  await expectDocument(page, locale, 'onboarding: the token');
  await page.getByLabel(c['token.label']).fill(MOCK_TOKEN);
  await page.getByRole('button', { name: c['token.check'] }).click();
  await expect(page.getByRole('list', { name: c['token.results'] })).toContainText('example-user');
  await next.click();
  await expect(
    page.getByRole('heading', { level: 1, name: c['onboarding.sync.title'] }),
  ).toBeVisible();
  await page.getByRole('button', { name: c['onboarding.sync.open'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: c['head.all.title'] })).toBeVisible();
}

/** The library as index cards and as the compact list (D52). */
async function library(run: Run): Promise<void> {
  const { page, locale, c, t } = run;
  const count = page.getByText(t('repos.count', { count: COUNT }), { exact: true });
  await expect(count).toBeAttached({ timeout: 60_000 });
  await expectDocument(page, locale, 'library: cards');
  const view = page.getByRole('group', { name: c['view.label'] });
  await view.getByRole('button', { name: c['view.compact'] }).click();
  await expect(view.getByRole('button', { name: c['view.compact'] })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectDocument(page, locale, 'library: compact list');
  await view.getByRole('button', { name: c['view.cards'] }).click();
}

/** The triage queue of the unsorted view, with its arrow back to the library. */
async function triage(run: Run): Promise<void> {
  const { page, locale, c } = run;
  await page
    .getByRole('navigation', { name: c['folders.views'], exact: true })
    .getByRole('button', { name: new RegExp(`^${c['nav.unsorted']}`, 'u') })
    .click();
  await page.getByRole('button', { name: c['triage.start'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: c['triage.title'] })).toBeVisible();
  await expectDocument(page, locale, 'triage queue');
  const back = page.getByRole('button', { name: c['triage.back'] }).first();
  expect(await arrowOf(back), 'the triage goes back').toBe(sideOf(locale, 'start'));
  await back.click();
  await expect(page.getByRole('heading', { level: 1, name: c['triage.title'] })).toHaveCount(0);
}

/** The settings page, whose header arrow goes back to the library, like the triage's. */
async function settings(run: Run): Promise<void> {
  const { page, locale, c } = run;
  await page.getByRole('link', { name: c['header.settings'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: c['settings.title'] })).toBeVisible();
  await expectDocument(page, locale, 'settings');
  const library = page.getByRole('link', { name: c['header.library'] });
  expect(await arrowOf(library), 'the header goes back to the library').toBe(
    sideOf(locale, 'start'),
  );
  await library.click();
  await expect(page.getByRole('heading', { level: 1, name: c['head.all.title'] })).toBeVisible();
}

/** The owner import route with the picker of TEAM_OWNER (T7.22). */
async function ownerImport(run: Run, extensionId: string): Promise<void> {
  const { page, locale, t } = run;
  await page.goto(extensionPage(extensionId, `/dashboard.html#/owner-import/${TEAM_OWNER}`));
  const list = page.getByRole('list', { name: t('ownerImport.list', { login: TEAM_OWNER }) });
  await expect(list.getByRole('listitem').first()).toBeVisible();
  await expectDocument(page, locale, 'owner import');
}

/** The popup on a pending capture (A39), before and after it saves the link to a repository. */
async function popup(run: Run, context: BrowserContext, extensionId: string): Promise<void> {
  const { locale, c } = run;
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await worker.evaluate(async () => {
    const pending = {
      url: 'https://docs.example.com/d/research',
      title: 'Research',
      stripped: false,
    };
    const api = globalThis as unknown as {
      readonly chrome: {
        readonly storage: { readonly session: { set(items: object): Promise<void> } };
      };
    };
    await api.chrome.storage.session.set({
      'capture.pending': { ...pending, expiresAt: Date.now() + 60_000 },
    });
  });
  const window = await context.newPage();
  await window.setViewportSize({ width: 400, height: 640 });
  await window.goto(extensionPage(extensionId, '/popup.html'));
  const dialog = window.getByRole('dialog', { name: c['capture.dialog'] });
  await expect(
    dialog.getByText('https://docs.example.com/d/research', { exact: true }),
  ).toBeVisible();
  await expectDocument(window, locale, 'popup');
  await dialog.getByRole('searchbox', { name: c['capture.search'] }).fill('atlas');
  await dialog.getByRole('checkbox', { name: REPO_NAME }).check();
  await dialog.getByRole('button', { name: c['capture.save'] }).click();
  await expect(dialog.getByRole('status')).toContainText(c['capture.savedTitle']);
  const open = dialog.getByRole('button', { name: c['capture.openInDashboard'] });
  expect(await arrowOf(open), 'the popup leads to the dashboard').toBe(sideOf(locale, 'end'));
  await expectDocument(window, locale, 'popup: saved');
  await window.close();
}

/** Every piece of `kind` on `site` has the run's language and direction on its frame (D53). */
async function expectPieces(site: Page, locale: Locale, kind: string, count: number) {
  const frame = { lang: locale, dir: locale === 'he' ? 'rtl' : 'ltr' };
  await expect
    .poll(() => pieceFrames(site, kind))
    .toEqual(Array.from({ length: count }, () => frame));
}

/** GitHub's own page keeps its language and direction, and does not scroll sideways. */
async function expectGitHubPage(site: Page): Promise<void> {
  await expect(site.locator('html')).toHaveAttribute('lang', 'en');
  expect(await site.locator('html').getAttribute('dir')).toBeNull();
  expect(await sidewaysScroll(site)).toBeLessThanOrEqual(0);
}

/** The English injected UI has no Hebrew letter outside user data (the mock library has none). */
async function expectNoHebrew(site: Page, locale: Locale): Promise<void> {
  if (locale === 'en') {
    expect(await piecesInHebrew(site), 'Hebrew letters in the English injected UI').toEqual([]);
  }
}

/**
 * 2026-12-28: whether the words of a link's title and of its site line start at the start of
 * their column in the open panel (a button centers its text); in Hebrew too, where the title is
 * English ("Research", which the popup saved to this repository). An error while the details
 * load reads as its message, so the poll goes on.
 */
async function linkLinesAtStart(site: Page, locale: Locale): Promise<readonly boolean[] | string> {
  const start = sideOf(locale, 'start');
  try {
    const column = (await pieceBox(site, 'panel', 'ro-link-text'))[start];
    const title = (await pieceTextBox(site, 'panel', 'ro-link-title'))[start];
    const where = (await pieceTextBox(site, 'panel', 'ro-link-site'))[start];
    return [Math.abs(title - column) <= 1, Math.abs(where - column) <= 1];
  } catch (error) {
    return String(error);
  }
}

/**
 * The injected badges and toolbar on the stars tab, and the panel of a repository page, closed
 * and open: their language and direction, the arrows of "Open dashboard" and "Edit in dashboard"
 * (forward, to the end of the reading direction), where the lines of a link start, no Hebrew
 * letter in English, and the page's width.
 */
async function injected(run: Run, context: BrowserContext): Promise<void> {
  const { locale, c } = run;
  const end = sideOf(locale, 'end');
  const site = await context.newPage();
  await site.goto(STARS);
  await expect(site.locator('[data-repo-organizer="badge"]')).toHaveCount(2);
  await expectPieces(site, locale, 'badge', 2);
  await expectPieces(site, locale, 'toolbar', 1);
  expect(await pieceArrows(site, 'toolbar', 'ro-forward', pointing), 'Open dashboard').toEqual([
    end,
  ]);
  await expectNoHebrew(site, locale);
  await expectGitHubPage(site);

  await site.goto(REPO);
  await expect(site.locator('[data-repo-organizer="panel"]')).toHaveCount(1);
  await expectPieces(site, locale, 'panel', 1);
  await clickButton(site, c['inject.panel.open']);
  await expect
    .poll(() => pieceArrows(site, 'panel', 'ro-forward', pointing), {
      message: 'Edit in dashboard',
    })
    .toEqual([end]);
  await expect
    .poll(() => linkLinesAtStart(site, locale), { message: 'the title and the site of a link' })
    .toEqual([true, true]);
  await expectNoHebrew(site, locale);
  await expectGitHubPage(site);
  await site.close();
}

for (const locale of ['en', 'he'] as const) {
  test(`shows every surface in ${locale} with its language, direction and width`, async ({
    context,
    page,
    extensionId,
  }) => {
    test.setTimeout(150_000);
    await serveGitHub(context, pageFor);
    const run: Run = { page, locale, c: CATALOGS[locale], t: createTranslator(locale) };
    await onboard(run, extensionId);
    await library(run);
    await triage(run);
    await settings(run);
    await ownerImport(run, extensionId);
    await popup(run, context, extensionId);
    await injected(run, context);
    expect(github?.requests().some((line) => line.startsWith('PUT '))).toBe(false);
  });
}
