// Try-out 2026-11-12, logged in: on the user's logged-in repository page nothing of the extension
// showed, nor the toolbar of the logged-in stars tab. Both pieces were in the page, beside a box in
// a flex row of GitHub's logged-in layouts, where an item takes the size of its content and the
// size container of a piece's frame gives it none: no width at all. These pages are synthetic
// models of those layouts of 2026-11 (no React root element around the title, whose header sits in
// a wrapping flex row; the starred list in a flex row), with the layout styles inline so a real
// layout engine draws them. Each piece takes the width of the box it goes before and keeps its
// fixed height (D56), and the panel's head lines up with the title, as on the anonymous page.
// D60 (2026-11-13, the user's choice B+D): the repository has a note and links, so its closed
// panel has a note row under the head that starts under the brand (86px in all). A trusted hover
// of 250ms on the note opens the note card as a manual popover in the top layer, above GitHub's
// content, with the rest of the note and the links' hosts, which the page holds only while it is
// open; a chip opens its link in a new tab from the background.
import type { Locator, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator } from '../../src/shared/i18n/translate';
import {
  clickButton,
  hoverButton,
  partTexts,
  pieceBox,
  pieceMatches,
  pieceTexts,
} from './closed-shadow';
import { expect, test } from './fixtures';
import { serveGitHub } from './github-pages';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { seedOrganized } from './seed-user-data';

const DATASET = { starred: 3, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;
const REPO = 'https://github.com/example-org/atlas-00000';
const STARS = 'https://github.com/example-user?tab=stars';
const WIDE = { width: 1280, height: 800 };
/** D60: the note and the links of atlas; only the first line of the note shows at once. */
const NOTE_LINES = [
  'Atlas maps the stars of the library.',
  'The rest waits for the card.',
] as const;
/** The note row's button, as DevTools reads it (without the text node of its one space). */
const NOTE_BUTTON = `${en['inject.badge.note']}${NOTE_LINES[0]}`;
const LINKS = [
  { url: 'https://github.com/example-org/atlas-00000/wiki', title: 'Atlas wiki' },
  { url: 'https://docs.example.test/atlas/guide?share=private', title: 'Atlas guide' },
] as const;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function githubPage(body: string): string {
  return (
    '<!doctype html><html lang="en" data-color-mode="light" data-light-theme="light" ' +
    'data-dark-theme="dark"><head><meta name="user-login" content="example-user">' +
    `<title>GitHub</title></head><body style="margin: 0">${body}</body></html>`
  );
}

const TITLE_ROW =
  '<div style="padding: 16px 0; border-bottom: 1px solid #d0d7de">' +
  '<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px">' +
  '<div id="repo-title-component"><div style="display: flex; align-items: center">' +
  '<div itemprop="name" title="atlas-00000"><strong>' +
  '<a href="/example-org/atlas-00000">atlas-00000</a></strong></div><span>Public</span>' +
  '</div></div></div></div>';

/** The logged-in repository page: the header, 32px in at its sides, in a wrapping flex row. */
const REPO_PAGE = githubPage(
  '<main id="ui-service-main-content"><div id="layout" style="max-width: 1280px; margin: 0 auto">' +
    '<div id="row" style="display: flex; flex-wrap: wrap">' +
    '<header style="width: 100%; padding: 0 32px; box-sizing: border-box">' +
    `${TITLE_ROW}</header>` +
    '<div style="flex: 1 1 100%; padding: 16px 32px"><p>README</p></div></div></div></main>',
);

function card(fullName: string): string {
  return `<div><h3><a href="/${fullName}">${fullName}</a></h3><p>A repository.</p></div>`;
}

/** The logged-in stars tab: the starred list in a flex row, inside a turbo-frame. */
const STARS_TAB = githubPage(
  '<main><div style="max-width: 1280px; margin: 0 auto; padding: 0 32px">' +
    '<turbo-frame id="user-starred-repos" style="display: block">' +
    '<div id="row" style="display: flex"><div style="width: 100%">' +
    `${card('example-org/atlas-00000')}${card('example-org/beacon-00001')}</div></div>` +
    '</turbo-frame></div></main>',
);

function pageFor(url: URL): string | null {
  if (url.pathname === '/example-org/atlas-00000') {
    return REPO_PAGE;
  }
  return url.pathname === '/example-user' && url.searchParams.get('tab') === 'stars'
    ? STARS_TAB
    : null;
}

async function boxOf(locator: Locator): Promise<{ readonly x: number; readonly width: number }> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error('The element has no box.');
  }
  return { x: Math.round(box.x), width: Math.round(box.width) };
}

async function heightOf(site: Page, kind: string): Promise<number> {
  const box = await site.locator(`[data-repo-organizer="${kind}"]`).boundingBox();
  return Math.round(box?.height ?? 0);
}

/**
 * D60: a trusted hover opens the note card after 250ms, in the top layer and above the page's
 * content, with the rest of the note and the hosts; moving away closes it, and its text leaves.
 */
async function expectNoteCard(site: Page): Promise<void> {
  const text = async () => (await pieceTexts(site, 'panel')).join(' | ');
  expect(await text()).not.toContain(NOTE_LINES[1]);
  expect(await text()).not.toContain('docs.example.test');
  await hoverButton(site, NOTE_BUTTON);
  await site.waitForTimeout(400);
  await expect.poll(text).toContain(NOTE_LINES[1]);
  expect(await text()).toContain('docs.example.test');
  expect(await pieceMatches(site, 'panel', 'ro-note-card', ':popover-open')).toBe(true);
  const [note, card] = await Promise.all([
    pieceBox(site, 'panel', 'ro-note-open'),
    pieceBox(site, 'panel', 'ro-note-card'),
  ]);
  expect(card.top).toBeGreaterThanOrEqual(note.bottom);
  expect(Math.abs(card.left - note.left)).toBeLessThanOrEqual(1);
  const middle = { x: (card.left + card.right) / 2, y: (card.top + card.bottom) / 2 };
  const topmost = await site.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-repo-organizer') ?? null,
    middle,
  );
  expect(topmost).toBe('panel');
  await site.mouse.move(4, WIDE.height - 4);
  await expect.poll(text).not.toContain(NOTE_LINES[1]);
  expect(await text()).not.toContain('docs.example.test');
}

test('draws the panel and the stars toolbar in the flex rows of the logged-in layouts', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await seedOrganized(worker, {
    fullName: 'example-org/atlas-00000',
    folders: [],
    tags: [],
    note: NOTE_LINES.join('\n'),
    links: LINKS,
  });
  const site = await context.newPage();
  await site.setViewportSize(WIDE);
  const texts = (kind: string) => async () => (await pieceTexts(site, kind)).join(' | ');

  // The repository page: the panel goes before the row, as wide as the layout; closed, its head
  // and its note row (D60): 8 + 1 + 38 + 30 + 1 + 8 = 86px.
  await site.goto(REPO);
  const panel = site.locator('[data-repo-organizer="panel"]');
  await expect(panel).toHaveCount(1);
  // Code review P-L3: the state's part exactly, not a search in the whole text.
  await expect
    .poll(() => partTexts(site, 'panel', 'ro-state-part'))
    .toEqual([en['inject.state.inLibrary']]);
  await expect.poll(() => partTexts(site, 'panel', 'ro-note-open')).toEqual([NOTE_BUTTON]);
  const layout = await boxOf(site.locator('#layout'));
  expect(await boxOf(panel)).toEqual(layout);
  expect(await heightOf(site, 'panel')).toBe(86);
  // Its frame starts where the title does: GitHub's 32px at the sides, `ro-page`'s own.
  const frame = await pieceBox(site, 'panel', 'ro-panel');
  const title = await boxOf(site.locator('#repo-title-component'));
  expect(Math.round(frame.left)).toBe(title.x);
  // D60: the note row starts under the brand.
  const brand = await pieceBox(site, 'panel', 'ro-brand');
  const note = await pieceBox(site, 'panel', 'ro-note-open');
  expect(Math.abs(note.left - brand.left)).toBeLessThanOrEqual(1);

  // D60: the card opens on a hover, in the top layer; a chip opens its link in a new tab.
  await expectNoteCard(site);
  const label = createTranslator('en')('inject.links.open', { title: LINKS[0].title });
  const [tab] = await Promise.all([context.waitForEvent('page'), clickButton(site, label)]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(LINKS[0].url);
  await tab.close();

  // The stars tab: the toolbar goes before the row, as wide as the frame, 54px high.
  await site.goto(STARS);
  const toolbar = site.locator('[data-repo-organizer="toolbar"]');
  await expect(toolbar).toHaveCount(1);
  await expect.poll(texts('toolbar')).toContain('2 repos on this page');
  expect(await boxOf(toolbar)).toEqual(await boxOf(site.locator('#user-starred-repos')));
  expect(await heightOf(site, 'toolbar')).toBe(54);
});
