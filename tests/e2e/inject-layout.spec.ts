// Code review LOW-12 and M2 (round 3), security review LOW-2: the closed panel of a repository page
// and the owner bar keep the same box whatever the library holds (a repository in the library,
// one outside it that the viewer has a fork of, the viewer's own fork; an owner with none or some
// of its repositories in the library), in English and in Hebrew, so a page script that reads the
// host's size learns nothing (D56). At a width of 400px they take two lines of a fixed 76px: the
// state keeps a line of its own instead of a few letters, and the Hide button stays whole. D59
// (try-out 2026-11-12): the head now also holds the folders, tags and actions of its state, and
// the closed panel is its head alone: 38px and its two borders, with 8px above and below.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator, type Translate } from '../../src/shared/i18n/translate';
import { buttonBox, pieceBox, pieceTexts, type InnerBox } from './closed-shadow';
import { expect, extensionPage, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { TEAM_OWNER } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 2, team: 4 };
const COUNT = DATASET.starred + DATASET.owned;
const GITHUB = 'https://github.com';
const REPO_PATH = '/example-org/atlas-00000';
// The mock's toolkit-001 is the viewer's own fork; its upstream is example-org's.
const FORK_PATH = '/example-user/toolkit-001';
const UPSTREAM_PATH = '/example-org/toolkit-001';
const TEAM_PAGE = `${GITHUB}/orgs/${TEAM_OWNER}/repositories`;
const ORG_PAGE = `${GITHUB}/orgs/example-org/repositories`;
const NARROW = { width: 400, height: 900 };

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function pageFor(url: URL): string | null {
  if ([REPO_PATH, FORK_PATH, UPSTREAM_PATH].includes(url.pathname)) {
    return renamed(fixture('repo-page'), { 'example-user/Hello-World': url.pathname.slice(1) });
  }
  if (url.pathname === `/orgs/${TEAM_OWNER}/repositories`) {
    return renamed(fixture('org-repositories'), { 'example-org': TEAM_OWNER });
  }
  return url.pathname === '/orgs/example-org/repositories' ? fixture('org-repositories') : null;
}

interface Visit {
  readonly url: string;
  readonly kind: 'panel' | 'toolbar';
  /** What the piece says once every answer came. */
  readonly says: readonly string[];
}

/** The repository pages and the owner pages, with what each piece says in `translate`'s language. */
function visits(translate: Translate): {
  readonly panels: readonly Visit[];
  readonly bars: readonly Visit[];
} {
  // pieceTexts drops the isolation marks around each parameter; so does the expected text.
  const t: Translate = (key, params) => translate(key, params).replace(/[⁨⁩]/gu, '');
  const behind = t('fork.behind', { count: 2 });
  const panels: readonly Visit[] = [
    { url: `${GITHUB}${REPO_PATH}`, kind: 'panel', says: [t('inject.state.inLibrary')] },
    { url: `${GITHUB}${FORK_PATH}`, kind: 'panel', says: [t('inject.state.inLibrary'), behind] },
    {
      url: `${GITHUB}${UPSTREAM_PATH}`,
      kind: 'panel',
      says: [t('inject.state.notInLibrary'), t('inject.state.yourFork', { status: behind })],
    },
  ];
  const bars: readonly Visit[] = [
    { url: TEAM_PAGE, kind: 'toolbar', says: [t('inject.owner.count', { count: 0, total: 4 })] },
    { url: ORG_PAGE, kind: 'toolbar', says: [t('inject.owner.countOnly', { count: 3 })] },
  ];
  return { panels, bars };
}

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Opens the visit, waits until its piece says everything, and gives the host's size. */
async function sizeOf(site: Page, visit: Visit): Promise<Size> {
  await site.goto(visit.url);
  const host = site.locator(`[data-repo-organizer="${visit.kind}"]`);
  await expect(host).toHaveCount(1);
  const text = async () => (await pieceTexts(site, visit.kind)).join(' | ');
  for (const part of visit.says) {
    await expect.poll(text).toContain(part);
  }
  const box = await host.boundingBox();
  if (box === null) {
    throw new Error(`The ${visit.kind} host of ${visit.url} has no box.`);
  }
  return { width: Math.round(box.width), height: Math.round(box.height) };
}

/** The sizes of the visits, one page after the other. */
function sizesOf(site: Page, list: readonly Visit[]): Promise<readonly Size[]> {
  return list.reduce<Promise<readonly Size[]>>(
    async (sizes, visit) => [...(await sizes), await sizeOf(site, visit)],
    Promise.resolve([]),
  );
}

function within(inner: InnerBox, outer: InnerBox): boolean {
  const slack = 0.5;
  return (
    inner.left >= outer.left - slack &&
    inner.right <= outer.right + slack &&
    inner.top >= outer.top - slack &&
    inner.bottom <= outer.bottom + slack
  );
}

/**
 * M2: at 400px the row is 76px high, the Hide button whole inside it, the state a long line (in
 * the panel, D59, the line of the state and the folders and tags).
 */
async function expectNarrowRow(site: Page, visit: Visit): Promise<void> {
  await sizeOf(site, visit);
  const rowClass = visit.kind === 'panel' ? 'ro-panel-head' : 'ro-toolbar';
  const row = await pieceBox(site, visit.kind, rowClass);
  const hide = await buttonBox(site, en['inject.hide']);
  const state = await pieceBox(site, visit.kind, visit.kind === 'panel' ? 'ro-info' : 'ro-state');
  expect(Math.round(row.height), `${visit.url}: the row's height`).toBe(76);
  expect(within(hide, row), `${visit.url}: the Hide button inside the row`).toBe(true);
  expect(hide.width, `${visit.url}: the Hide button's width`).toBeGreaterThanOrEqual(36);
  expect(state.width, `${visit.url}: the state's line`).toBeGreaterThan(250);
}

test('keeps the size of the panel and the owner bar whatever they say, also at 400px', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(180_000);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const site = await context.newPage();
  const english = visits(createTranslator('en'));
  // The fork status comes with the first full sync, a little after the library.
  const [, forkVisit] = english.panels;
  if (forkVisit === undefined) {
    throw new Error('No fork page.');
  }
  await expect(async () => {
    await site.goto(forkVisit.url);
    const text = async () => (await pieceTexts(site, 'panel')).join(' | ');
    await expect.poll(text, { timeout: 3000 }).toContain(forkVisit.says[1] ?? '');
  }).toPass({ timeout: 30_000 });

  // LOW-12: one size for the three states of the panel, and for both owner bars.
  const panels = await sizesOf(site, english.panels);
  const bars = await sizesOf(site, english.bars);
  expect(panels).toEqual(panels.map(() => panels[0]));
  expect(bars).toEqual(bars.map(() => bars[0]));
  // D59: no band under the closed head (it was 74px): 8 + 1 + 38 + 1 + 8.
  expect(panels[0]?.height).toBe(56);

  // M2: two lines of a fixed height at 400px, the Hide button whole, the state on its own line.
  await site.setViewportSize(NARROW);
  const narrowPanels = await sizesOf(site, english.panels);
  expect(narrowPanels).toEqual(narrowPanels.map(() => narrowPanels[0]));
  for (const visit of [...english.panels, ...english.bars]) {
    await expectNarrowRow(site, visit);
  }

  // The same sizes in Hebrew, where every text is another length.
  await site.setViewportSize({ width: 1280, height: 720 });
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  const toggle = `${en['language.toggle.label']} ${en['language.toggle.aria']}`;
  await page.getByRole('button', { name: toggle, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  const hebrew = visits(createTranslator('he'));
  expect(await sizesOf(site, hebrew.panels)).toEqual(panels);
  expect(await sizesOf(site, hebrew.bars)).toEqual(bars);
});
