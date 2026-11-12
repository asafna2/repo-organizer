// Code review LOW-12 and M2 (round 3), security review LOW-2: the closed panel of a repository page
// and the owner bar keep the same box whatever the library holds (a repository in the library,
// one outside it that the viewer has a fork of, the viewer's own fork; an owner with none or some
// of its repositories in the library), in English and in Hebrew, so a page script that reads the
// host's size learns nothing (D56). At a width of 400px they take two lines of a fixed 76px: the
// state keeps a line of its own instead of a few letters, and the Hide button stays whole. D59
// (try-out 2026-11-12): the head also holds the folders, tags and note flag of its repository and
// the actions of its state, and the closed panel is its head alone: 38px and its two borders,
// with 8px above and below (94px at 400px). Security review R5-L4: the same box with a full
// summary (a 100-letter folder, five tags, "+N", a note) and for a refused state; code review M4:
// the note flag and "+N" stay whole inside the head at both widths.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator, type Translate } from '../../src/shared/i18n/translate';
import { buttonBox, partTexts, pieceBox, pieceTexts, type InnerBox } from './closed-shadow';
import { expect, extensionPage, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { TEAM_OWNER } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { seedOrganized } from './seed-user-data';

const DATASET = { starred: 3, owned: 2, team: 4 };
const COUNT = DATASET.starred + DATASET.owned;
const GITHUB = 'https://github.com';
const REPO_PATH = '/example-org/atlas-00000';
// The mock's toolkit-001 is the viewer's own fork; its upstream is example-org's.
const FORK_PATH = '/example-user/toolkit-001';
const UPSTREAM_PATH = '/example-org/toolkit-001';
const PROBE = /^\/example-org\/probe-\d+$/u;
const TEAM_PAGE = `${GITHUB}/orgs/${TEAM_OWNER}/repositories`;
const ORG_PAGE = `${GITHUB}/orgs/example-org/repositories`;
const NARROW = { width: 400, height: 900 };
const WIDE = { width: 1280, height: 720 };

/** A full summary: a folder of 100 letters, five tags (one of 40), a note; the head draws 4. */
const FULL = {
  fullName: REPO_PATH.slice(1),
  folders: ['A folder whose name goes on and on '.repeat(3).slice(0, 100)],
  tags: [
    'a-tag-whose-name-has-forty-letters-in-it',
    'browser-automation',
    'desktop',
    'to-try',
    'zz',
  ],
  note: 'A note on atlas.',
} as const;
/** The user's own case at 400px: one folder, two tags and a note (code review M4). */
const SMALL = {
  fullName: FORK_PATH.slice(1),
  folders: ['Research'],
  tags: ['agents', 'self-hosted'],
  note: 'A note on the fork.',
} as const;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function pageFor(url: URL): string | null {
  if ([REPO_PATH, FORK_PATH, UPSTREAM_PATH].includes(url.pathname) || PROBE.test(url.pathname)) {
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
  /** What the piece says once every answer came, somewhere in its text. */
  readonly says: readonly string[];
  /**
   * Code review P-L3: the parts of its state line, each exactly. In Hebrew "not saved with you"
   * holds "saved with you", so a search in the whole text cannot tell them apart.
   */
  readonly state?: readonly string[];
  /** D59: the parts of the head's summary that must stay whole (code review M4). */
  readonly whole?: readonly string[];
}

/** `translate` without the isolation marks around each parameter, as pieceTexts reads text. */
function plainly(translate: Translate): Translate {
  return (key, params) => translate(key, params).replace(/[⁨⁩]/gu, '');
}

/** The repository pages and the owner pages, with what each piece says in `translate`'s language. */
function visits(translate: Translate): {
  readonly panels: readonly Visit[];
  readonly bars: readonly Visit[];
} {
  const t = plainly(translate);
  const behind = t('fork.behind', { count: 2 });
  const [inLibrary, hasNote] = [t('inject.state.inLibrary'), t('inject.summary.hasNote')];
  const more = t('inject.summary.more', { count: 2 });
  const yourFork = t('inject.state.yourFork', { status: behind });
  const panels: readonly Visit[] = [
    {
      url: `${GITHUB}${REPO_PATH}`,
      kind: 'panel',
      says: [hasNote, more],
      state: [inLibrary],
      whole: ['ro-note-flag', 'ro-more'],
    },
    {
      url: `${GITHUB}${FORK_PATH}`,
      kind: 'panel',
      says: [hasNote],
      state: [inLibrary, behind],
      whole: ['ro-note-flag'],
    },
    {
      url: `${GITHUB}${UPSTREAM_PATH}`,
      kind: 'panel',
      says: [],
      state: [t('inject.state.notInLibrary'), yourFork],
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

async function hostSize(site: Page, kind: Visit['kind']): Promise<Size> {
  const box = await site.locator(`[data-repo-organizer="${kind}"]`).boundingBox();
  if (box === null) {
    throw new Error(`The ${kind} host has no box.`);
  }
  return { width: Math.round(box.width), height: Math.round(box.height) };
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
  if (visit.state !== undefined) {
    await expect.poll(() => partTexts(site, visit.kind, 'ro-state-part')).toEqual(visit.state);
  }
  return hostSize(site, visit.kind);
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

/** M4: the note flag and "+N" lie whole inside the summary, which lies inside the head. */
async function expectWhole(site: Page, visit: Visit): Promise<void> {
  if (visit.whole === undefined) {
    return;
  }
  await sizeOf(site, visit);
  const head = await pieceBox(site, 'panel', 'ro-panel-head');
  const summary = await pieceBox(site, 'panel', 'ro-summary');
  expect(within(summary, head), `${visit.url}: the summary inside the head`).toBe(true);
  for (const className of visit.whole) {
    const part = await pieceBox(site, 'panel', className);
    expect(within(part, summary), `${visit.url}: .${className} inside the summary`).toBe(true);
    expect(part.cut, `${visit.url}: .${className} not cut`).toBe(false);
  }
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

/**
 * R5-L4: a fresh tab names 20 repositories, the most a tab may in a minute, then a 21st, whose
 * state is refused: its head keeps "Show details" and Hide, and its box at both widths.
 */
async function refusedSizes(probe: Page, translate: Translate): Promise<readonly Size[]> {
  const t = plainly(translate);
  const text = async () => (await pieceTexts(probe, 'panel')).join(' | ');
  // Code review P-L3: the state's parts exactly, not a search in the whole text.
  const state = () => partTexts(probe, 'panel', 'ro-state-part');
  for (const index of Array.from({ length: 20 }, (_, at) => at)) {
    await probe.goto(`${GITHUB}/example-org/probe-${String(index).padStart(2, '0')}`);
    await expect.poll(state).toEqual([t('inject.state.notInLibrary')]);
  }
  await probe.goto(`${GITHUB}/example-org/probe-20`);
  await expect.poll(text).toContain(t('inject.panel.open'));
  await probe.waitForTimeout(1500);
  expect(await state()).toEqual([]);
  const wide = await hostSize(probe, 'panel');
  await probe.setViewportSize(NARROW);
  return [wide, await hostSize(probe, 'panel')];
}

test('keeps the size of the panel and the owner bar whatever they say, also at 400px', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(240_000);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await seedOrganized(worker, FULL);
  await seedOrganized(worker, SMALL);
  const site = await context.newPage();
  await site.setViewportSize(WIDE);
  const english = visits(createTranslator('en'));
  // The fork status comes with the first full sync, a little after the library.
  const [, forkVisit] = english.panels;
  if (forkVisit === undefined) {
    throw new Error('No fork page.');
  }
  await expect(async () => {
    await site.goto(forkVisit.url);
    const parts = () => partTexts(site, 'panel', 'ro-state-part');
    await expect.poll(parts, { timeout: 3000 }).toEqual(forkVisit.state);
  }).toPass({ timeout: 30_000 });

  // LOW-12: one size for the three states of the panel, and for both owner bars.
  const panels = await sizesOf(site, english.panels);
  const bars = await sizesOf(site, english.bars);
  expect(panels).toEqual(panels.map(() => panels[0]));
  expect(bars).toEqual(bars.map(() => bars[0]));
  // D59: no band under the closed head (it was 74px): 8 + 1 + 38 + 1 + 8.
  expect(panels[0]?.height).toBe(56);
  for (const visit of english.panels) {
    await expectWhole(site, visit);
  }

  // M2: two lines of a fixed height at 400px, the Hide button whole, the state on its own line.
  await site.setViewportSize(NARROW);
  const narrowPanels = await sizesOf(site, english.panels);
  expect(narrowPanels).toEqual(narrowPanels.map(() => narrowPanels[0]));
  expect(narrowPanels[0]?.height).toBe(94);
  for (const visit of [...english.panels, ...english.bars]) {
    await expectNarrowRow(site, visit);
    await expectWhole(site, visit);
  }

  // The same sizes in Hebrew, where every text is another length.
  await site.setViewportSize(WIDE);
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  const toggle = `${en['language.toggle.label']} ${en['language.toggle.aria']}`;
  await page.getByRole('button', { name: toggle, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  const hebrew = visits(createTranslator('he'));
  expect(await sizesOf(site, hebrew.panels)).toEqual(panels);
  expect(await sizesOf(site, hebrew.bars)).toEqual(bars);
  for (const visit of hebrew.panels) {
    await expectWhole(site, visit);
  }

  // R5-L4: a refused state, in a tab of its own, has the same box at both widths.
  const probe = await context.newPage();
  await probe.setViewportSize(WIDE);
  expect(await refusedSizes(probe, createTranslator('he'))).toEqual([panels[0], narrowPanels[0]]);
});
