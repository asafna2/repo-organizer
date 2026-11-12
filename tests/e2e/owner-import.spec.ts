// T7.25 (FR-19, D45, D46, D47, PRD 3.8) against the local mock server and the organization page
// fixture, served for https://github.com by `context.route`. The injected toolbar's "Import from
// example-team" (a trusted click, closed-shadow.ts) opens the dashboard's import route; forks and
// archived repositories are hidden with their count; one row is starred and the rest saved into a
// new folder named after the owner; the preview writes nothing; the import runs to done (one
// PUT); the route opened again shows that import with its undo, and its picker offers the folder
// the import made as the existing one (D47, the user's question of 2026-11-12); and after the
// undo there is no new star in the mock, no new save, and the folder the import created is gone.
import type { BrowserContext, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator } from '../../src/shared/i18n/translate';
import { watchHosts } from './backup';
import { clickButton, pieceTexts } from './closed-shadow';
import { expect, extensionPage, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { TEAM_OWNER, teamRepoJson } from './mock-data';
import { connectMockToken, waitForRepos } from './onboarding';

// Ten repositories of the organization: forks at 3 and 8, archived at 4 and 9 (mock-data.ts).
const DATASET = { starred: 3, owned: 1, starWrite: true, team: 10 };
const COUNT = DATASET.starred + DATASET.owned;
const TEAM = Array.from({ length: DATASET.team }, (_, i) => teamRepoJson(i));
const SHOWN = TEAM.filter((repo) => !repo.fork && !repo.archived);
const HIDDEN = TEAM.length - SHOWN.length;
const ORG_PAGE = `https://github.com/orgs/${TEAM_OWNER}/repositories`;
const ROUTE = `#/owner-import/${TEAM_OWNER}`;
// The visible text comes from the English catalog, with its bidi isolates around parameters.
const t = createTranslator('en');

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function pageFor(url: URL): string | null {
  return url.pathname === `/orgs/${TEAM_OWNER}/repositories`
    ? renamed(fixture('org-repositories'), { 'example-org': TEAM_OWNER })
    : null;
}

/** Clicks the toolbar's import button on the organization page; answers the import route's page. */
async function openFromToolbar(context: BrowserContext): Promise<Page> {
  const site = await context.newPage();
  await site.goto(ORG_PAGE);
  await expect(site.locator('[data-repo-organizer="toolbar"]')).toHaveCount(1);
  // The button's text has bidi isolates around the login; pieceTexts drops them.
  const label = t('inject.owner.import', { login: TEAM_OWNER });
  const shown = label.replace(/[\u2068\u2069]/gu, '');
  // React renders inside the closed root after the host is placed: poll its text.
  await expect.poll(async () => (await pieceTexts(site, 'toolbar')).join(' ')).toContain(shown);
  // D56 (the user's item 16): the bar says how much of the owner the library holds.
  await expect
    .poll(async () => (await pieceTexts(site, 'toolbar')).join(' '))
    .toContain(`In your library: 0 of ${String(DATASET.team)}`);
  await clickButton(site, label);
  // `dashboard/open` moves the open dashboard tab to the route, or opens a new tab.
  const onRoute = () => context.pages().find((each) => each.url().endsWith(ROUTE));
  await expect.poll(() => onRoute() !== undefined, { timeout: 15_000 }).toBe(true);
  const dashboard = onRoute();
  if (dashboard === undefined) {
    throw new Error('The import route did not open.');
  }
  return dashboard;
}

/** Picks every shown row, the first one starred on GitHub and the rest saved in the extension. */
async function pickRows(dashboard: Page): Promise<string> {
  const list = dashboard.getByRole('list', { name: t('ownerImport.list', { login: TEAM_OWNER }) });
  await expect(list.getByRole('listitem')).toHaveCount(SHOWN.length);
  await expect(list.getByText(en['ownerImport.fork'], { exact: true })).toHaveCount(0);
  await expect(list.getByText(en['ownerImport.archived'], { exact: true })).toHaveCount(0);
  for (const repo of SHOWN) {
    await list.getByRole('checkbox', { name: repo.name, exact: true }).check();
  }
  const [starred] = SHOWN;
  if (starred === undefined) {
    throw new Error('The dataset has no repository to star.');
  }
  await list
    .getByRole('button', {
      name: t('ownerImport.row.toggleName', {
        choice: en['ownerImport.row.save'],
        name: starred.name,
      }),
    })
    .click();
  const chosen = t('ownerImport.chosen', {
    count: SHOWN.length,
    stars: 1,
    saves: SHOWN.length - 1,
  });
  await expect(dashboard.getByText(chosen, { exact: true })).toBeVisible();
  await expect(
    dashboard.getByRole('checkbox', { name: t('ownerImport.folder', { login: TEAM_OWNER }) }),
  ).toBeChecked();
  return starred.full_name;
}

/** The preview names what will happen and writes nothing; then the import starts. */
async function previewAndConfirm(dashboard: Page): Promise<void> {
  await dashboard.getByRole('button', { name: en['ownerImport.preview'], exact: true }).click();
  await expect(
    dashboard.getByRole('heading', { level: 2, name: en['ownerImport.previewTitle'] }),
  ).toBeVisible();
  const lines = [
    t('ownerImport.preview.star', { count: 1 }),
    t('ownerImport.preview.save', { count: SHOWN.length - 1 }),
    t('ownerImport.preview.folder', { name: TEAM_OWNER }),
  ];
  for (const line of lines) {
    await expect(dashboard.getByText(line, { exact: true })).toBeVisible();
  }
  expect(github?.requests().filter((line) => line.startsWith('PUT '))).toEqual([]);
  await dashboard
    .getByRole('button', { name: t('ownerImport.confirm', { count: SHOWN.length }) })
    .click();
}

/** The library: its number of repositories, the import's folder, and the saved view. */
async function expectLibrary(
  dashboard: Page,
  extensionId: string,
  expected: { readonly count: number; readonly folder: boolean; readonly saved: number },
): Promise<void> {
  await dashboard.goto(extensionPage(extensionId, '/dashboard.html#/'));
  await waitForRepos(dashboard, expected.count);
  const folder = dashboard.getByRole('treeitem', { name: new RegExp(TEAM_OWNER, 'u') });
  await expect(folder).toHaveCount(expected.folder ? 1 : 0);
  await dashboard.getByRole('button', { name: /^Saved in extension/u }).click();
  await expect(
    dashboard.getByRole('heading', { level: 1, name: en['head.saved.title'] }),
  ).toBeVisible();
  const grid = dashboard.getByRole('list', { name: en['grid.label'] });
  await expect(grid.getByRole('article')).toHaveCount(expected.saved);
}

test('imports from an organization page through the preview, and the undo cleans up', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  const hosts = watchHosts(page);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);

  const dashboard = await openFromToolbar(context);
  await expect(
    dashboard.getByRole('heading', {
      level: 1,
      name: t('ownerImport.title', { login: TEAM_OWNER }),
    }),
  ).toBeVisible();
  await expect(
    dashboard.getByText(t('ownerImport.count.Organization', { count: TEAM.length }), {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    dashboard.getByText(t('ownerImport.hidden', { count: HIDDEN }), { exact: true }),
  ).toBeVisible();
  const starred = await pickRows(dashboard);
  await previewAndConfirm(dashboard);

  const progress = dashboard.getByRole('status').filter({ hasText: /Starred: /u });
  await expect(progress).toContainText(en['ownerImport.state.done'], { timeout: 30_000 });
  await expect(progress).toContainText(`Starred: 1. Saved: ${String(SHOWN.length - 1)}.`);
  expect(github?.requests()).toContain(`PUT /user/starred/${starred}`);
  expect(github?.starsAdded()).toEqual([starred.toLowerCase()]);
  await expectLibrary(dashboard, extensionId, {
    count: COUNT + SHOWN.length,
    folder: true,
    saved: SHOWN.length - 1,
  });

  // The route opened again shows the import that is not undone, with its undo, which asks first
  // (data loss found in the user's testing, 2026-11-08). Its picker reads the folder the import
  // made from the database and offers it as the existing folder, never a second new one.
  await dashboard.goto(extensionPage(extensionId, `/dashboard.html${ROUTE}`));
  await expect(
    dashboard.getByRole('checkbox', {
      name: t('ownerImport.folderExisting', { login: TEAM_OWNER }),
    }),
  ).toBeChecked();
  await dashboard.getByRole('button', { name: en['ownerImport.undoAsk'], exact: true }).click();
  await dashboard.getByRole('button', { name: en['ownerImport.undo'], exact: true }).click();
  await expect(dashboard.getByRole('status').filter({ hasText: /Starred: /u })).toContainText(
    en['ownerImport.state.undone'],
    { timeout: 30_000 },
  );
  expect(github?.requests()).toContain(`DELETE /user/starred/${starred}`);
  expect(github?.starsAdded()).toEqual([]);
  await expectLibrary(dashboard, extensionId, { count: COUNT, folder: false, saved: 0 });
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
