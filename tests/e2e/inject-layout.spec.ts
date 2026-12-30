// Code review LOW-12 and M2 (round 3), security review LOW-2: the closed panel of a repository page
// and the owner bar keep the same box whatever the library holds (a repository in the library,
// one outside it that the viewer has a fork of, the viewer's own fork; an owner with none or some
// of its repositories in the library), in English and in Hebrew, so a page script that reads the
// host's size learns nothing (D56). At a width of 400px they take two lines of a fixed 76px: the
// state keeps a line of its own instead of a few letters, and the Hide button stays whole. D59
// (try-out 2026-11-12): the head also holds the folders and tags of its repository and the
// actions of its state, and the closed panel is its head alone: 38px and its two borders, with 8px
// above and below (94px at 400px). Security review R5-L4: the same box with a full summary (a
// 100-letter folder, five tags, "+N") and for a refused state; code review M4: "+N" stays whole
// inside the head at both widths. D60 (2026-11-13, the user's choice B+D): a repository in the
// library with a note or links gets a second row of a fixed 30px under its head, so its host is
// 86px high (124px at 400px), whatever the row says; without them, outside the library and for a
// refused state it stays 56px (94px). The row's "+N" stays whole, and at 400px the note keeps
// about 40% of the room it shares with the chips, which shrink first. The user accepted that the
// host's height says whether the repository has a note or links. D65 (2026-12-30, the user: the
// panel can hardly be seen): the head is 54px (96px below 840px), the folders and tags have a row
// of their own of 40px under it, and the note row is 40px: 72px for the head alone (114px below
// 840px), and 40px more for each row, whatever it says. The row of folders and tags tells no more than its
// names, which the page can already read (R5-M1).
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator, type Translate } from '../../src/shared/i18n/translate';
import { buttonBox, partTexts, pieceBox, pieceTexts } from './closed-shadow';
import { expect, extensionPage, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { TEAM_OWNER } from './mock-data';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { expectRowBoxes, hostHeight, stateWhole, within, type PanelRows } from './panel-rows';
import { seedOrganized } from './seed-user-data';

const DATASET = { starred: 3, owned: 2, team: 4 };
const COUNT = DATASET.starred + DATASET.owned;
const GITHUB = 'https://github.com';
const REPO_PATH = '/example-org/atlas-00000';
// The mock's toolkit-001 is the viewer's own fork; its upstream is example-org's.
const FORK_PATH = '/example-user/toolkit-001';
const UPSTREAM_PATH = '/example-org/toolkit-001';
// D60: starred repositories of the mock with links and no note, and with nothing on them.
const LINKS_PATH = '/example-org/beacon-00001';
const PLAIN_PATH = '/example-org/compass-00002';
const PAGES = [REPO_PATH, FORK_PATH, UPSTREAM_PATH, LINKS_PATH, PLAIN_PATH];
const PROBE = /^\/example-org\/probe-\d+$/u;
const TEAM_PAGE = `${GITHUB}/orgs/${TEAM_OWNER}/repositories`;
const ORG_PAGE = `${GITHUB}/orgs/example-org/repositories`;
const NARROW = { width: 400, height: 900 };
const WIDE = { width: 1280, height: 720 };
/**
 * The review of D65: the head is on two lines while its host is 840px wide or less, on one from
 * 841px. The window is wider than the host by what it is at 1280px (the fixture's body keeps its
 * margins of 8px, and a headed run may draw a scrollbar).
 */
const MIDDLE = [
  { host: 720, twoLines: true },
  { host: 841, twoLines: false },
] as const;

const FULL_NOTE =
  'A note on atlas that says at some length what the repository does and why it was kept, ' +
  'so that the note row cuts it';
/**
 * A full summary: a folder of 100 letters, five tags (one of 40), a long note and four links; the
 * head draws 4 items, the note row the first line of the note and 3 links (D60).
 */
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
  note: `${FULL_NOTE}\nA second line.`,
  links: [
    { url: 'https://docs.example.test/atlas/guide', title: 'The guide of atlas, in full detail' },
    { url: 'https://chat.example.test/share/atlas', title: 'Research chat' },
    { url: 'https://drive.example.test/file/d/atlas', title: 'Spec' },
    { url: 'https://four.example.test/atlas', title: 'Fourth' },
  ],
} as const;
/** The user's own case at 400px: one folder, two tags and a note (code review M4). */
const SMALL = {
  fullName: FORK_PATH.slice(1),
  folders: ['Research'],
  tags: ['agents', 'self-hosted'],
  note: 'A note on the fork.',
} as const;
/** D60: links and no note; the note row draws the chips alone. */
const LINKS_ONLY = {
  fullName: LINKS_PATH.slice(1),
  folders: [],
  tags: [],
  note: null,
  links: [
    { url: 'https://docs.example.test/beacon', title: 'Beacon docs' },
    { url: 'https://chat.example.test/share/beacon', title: 'Beacon chat' },
  ],
} as const;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function pageFor(url: URL): string | null {
  if (PAGES.includes(url.pathname) || PROBE.test(url.pathname)) {
    return renamed(fixture('repo-page'), { 'example-user/Hello-World': url.pathname.slice(1) });
  }
  if (url.pathname === `/orgs/${TEAM_OWNER}/repositories`) {
    return renamed(fixture('org-repositories'), { 'example-org': TEAM_OWNER });
  }
  return url.pathname === '/orgs/example-org/repositories' ? fixture('org-repositories') : null;
}

interface Visit extends PanelRows {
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
  const inLibrary = t('inject.state.inLibrary');
  // D60: the note row's button, as DevTools reads it (without the text node of its one space).
  const note = (line: string) => `${t('inject.badge.note')}${line}`;
  const more = t('inject.summary.more', { count: 2 });
  const yourFork = t('inject.state.yourFork', { status: behind });
  const panels: readonly Visit[] = [
    {
      url: `${GITHUB}${REPO_PATH}`,
      kind: 'panel',
      says: [note(FULL_NOTE), more],
      state: [inLibrary],
      whole: ['ro-more'],
      row: 'note-and-more',
      summary: true,
    },
    {
      url: `${GITHUB}${FORK_PATH}`,
      kind: 'panel',
      says: [note(SMALL.note)],
      state: [inLibrary, behind],
      row: 'note',
      summary: true,
    },
    {
      url: `${GITHUB}${UPSTREAM_PATH}`,
      kind: 'panel',
      says: [],
      state: [t('inject.state.notInLibrary'), yourFork],
    },
    {
      url: `${GITHUB}${LINKS_PATH}`,
      kind: 'panel',
      says: ['Beacon docs', 'Beacon chat'],
      state: [inLibrary],
      row: 'links',
    },
    { url: `${GITHUB}${PLAIN_PATH}`, kind: 'panel', says: [], state: [inLibrary] },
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

/** M4: "+N" lies whole inside the summary, which lies inside its row (D65). */
async function expectWhole(site: Page, visit: Visit): Promise<void> {
  if (visit.whole === undefined) {
    return;
  }
  await sizeOf(site, visit);
  const row = await pieceBox(site, 'panel', 'ro-summary-row');
  const summary = await pieceBox(site, 'panel', 'ro-summary');
  expect(within(summary, row), `${visit.url}: the summary inside its row`).toBe(true);
  for (const className of visit.whole) {
    const part = await pieceBox(site, 'panel', className);
    expect(within(part, summary), `${visit.url}: .${className} inside the summary`).toBe(true);
    expect(part.cut, `${visit.url}: .${className} not cut`).toBe(false);
  }
}

/**
 * D60, D65: the rows lie under the head inside the panel, one after the other, each 40px high;
 * the note row's "+N" of links is whole; at 400px (`narrow`) the note keeps about 40% of the room
 * it shares with the chips. A panel without a row draws none.
 */
async function expectRows(site: Page, visit: Visit, narrow: boolean): Promise<void> {
  await sizeOf(site, visit);
  await expectRowBoxes(site, visit, visit.url);
  if (visit.row === 'note-and-more') {
    const row = await pieceBox(site, 'panel', 'ro-note-row');
    const more = await pieceBox(site, 'panel', 'ro-links-more');
    expect(within(more, row) && !more.cut, `${visit.url}: the row's "+N" whole`).toBe(true);
    const note = await pieceBox(site, 'panel', 'ro-note-open');
    const links = await pieceBox(site, 'panel', 'ro-note-links');
    const share = note.width / (note.width + links.width);
    expect(share, `${visit.url}: the note's share of the row`).toBeGreaterThan(narrow ? 0.4 : 0.5);
  }
}

/**
 * M2: at 400px the row is 76px high (D65: the panel's head 96px), the Hide button whole inside it,
 * the state a long line.
 */
async function expectNarrowRow(site: Page, visit: Visit): Promise<void> {
  await sizeOf(site, visit);
  const rowClass = visit.kind === 'panel' ? 'ro-panel-head' : 'ro-toolbar';
  const row = await pieceBox(site, visit.kind, rowClass);
  const hide = await buttonBox(site, en['inject.hide']);
  const state = await pieceBox(site, visit.kind, visit.kind === 'panel' ? 'ro-info' : 'ro-state');
  const height = visit.kind === 'panel' ? 96 : 76;
  expect(Math.round(row.height), `${visit.url}: the row's height`).toBe(height);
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
  await seedOrganized(worker, LINKS_ONLY);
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

  // LOW-12: one width for every panel, and one size for both owner bars. D59: no band under the
  // closed head. D65: 8 + 1 + 54 + 1 + 8 = 72 for the head alone, and each row adds its 40px,
  // whatever it says.
  const heights = (sizes: readonly Size[]) => sizes.map((size) => size.height);
  const panels = await sizesOf(site, english.panels);
  const bars = await sizesOf(site, english.bars);
  expect(new Set(panels.map((size) => size.width)).size).toBe(1);
  expect(heights(panels)).toEqual(english.panels.map((visit) => hostHeight(visit, false)));
  expect(bars).toEqual(bars.map(() => bars[0]));
  for (const visit of english.panels) {
    await expectWhole(site, visit);
    await expectRows(site, visit, false);
  }

  // M2: two lines of a fixed height at 400px, the Hide button whole, the state on its own line;
  // D65: the rows keep their 40px under the 96px head (8 + 1 + 96 + 1 + 8 = 114, and 40 a row).
  await site.setViewportSize(NARROW);
  const narrowPanels = await sizesOf(site, english.panels);
  expect(new Set(narrowPanels.map((size) => size.width)).size).toBe(1);
  expect(heights(narrowPanels)).toEqual(english.panels.map((visit) => hostHeight(visit, true)));
  for (const visit of [...english.panels, ...english.bars]) {
    await expectNarrowRow(site, visit);
    await expectWhole(site, visit);
  }
  for (const visit of english.panels) {
    await expectRows(site, visit, true);
  }
  // The review of D65: one line cut "In your library" between 640 and about 722px; the head takes
  // its two lines below 840px, by its width alone, and keeps the state's first part whole.
  const margin = WIDE.width - (panels[0]?.width ?? WIDE.width);
  for (const { host, twoLines } of MIDDLE) {
    await site.setViewportSize({ width: host + margin, height: 900 });
    for (const visit of english.panels) {
      const at = `${visit.url} in a host of ${String(host)}px`;
      const height = hostHeight(visit, twoLines);
      expect(await sizeOf(site, visit), at).toEqual({ width: host, height });
      expect(await stateWhole(site), `${at}: the state's first part whole`).toBe(true);
    }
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

  // R5-L4: a refused state, in a tab of its own, has the box of a panel without rows at both
  // widths (D60, D65: no summary, so no row).
  const plain = english.panels.findIndex((visit) => visit.url.endsWith(PLAIN_PATH));
  const probe = await context.newPage();
  await probe.setViewportSize(WIDE);
  expect(await refusedSizes(probe, createTranslator('he'))).toEqual([
    panels[plain],
    narrowPanels[plain],
  ]);
});
