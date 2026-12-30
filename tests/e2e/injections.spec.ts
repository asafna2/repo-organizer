// T7.11 against the github-dom fixtures, served for https://github.com by `context.route`, and the
// local mock API: the injected UI shows badges on the viewer's stars tab and repositories tab and
// the panel of a repository page; a page whose anchors are missing stays exactly as it was and the
// problem is listed in Diagnostics; "Hide" removes everything at once (only "Show" stays, also
// after a reload) and "Show" brings it back. The fixtures name other repositories, so the route
// renames them to repositories of the mock library; a card outside the library gets no badge.
// Security review LOW-1: the page's own CSS cannot make a host transparent, and a click under a
// parent the page made invisible opens no details. D59 (try-out 2026-11-12): the closed head says
// at once what the library holds, a tag added in the details included.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { createTranslator } from '../../src/shared/i18n/translate';
import { buttonStyle, clickButton, partTexts, pieceStyle, pieceTexts } from './closed-shadow';
import { expect, extensionPage, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { recordMessageTypes } from './worker-messages';

const DATASET = { starred: 3, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;
const STARS = 'https://github.com/example-user?tab=stars';
const REPOS = 'https://github.com/example-user?tab=repositories';
const REPO = 'https://github.com/example-org/atlas-00000';
const DRIFT = 'https://github.com/example-user?tab=stars&drift=1';
const FORK_PATH = '/example-user/toolkit-001';
const UPSTREAM_PATH = '/example-org/toolkit-001';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** The page for a github.com URL: a fixture with the mock library's names, or nothing. */
function pageFor(url: URL): string | null {
  if (url.pathname === '/example-user' && url.searchParams.get('drift') === '1') {
    // DOM drift: GitHub no longer puts the repository links in headings.
    return fixture('stars-tab').replace(/<(\/?)h3>/gu, '<$1div>');
  }
  if (url.pathname === '/example-user' && url.searchParams.get('tab') === 'stars') {
    return renamed(fixture('stars-tab'), {
      'violet-org/boysenberry-repo': 'example-org/atlas-00000',
      'example-user/Spoon-Knife': 'example-org/beacon-00001',
    });
  }
  if (url.pathname === '/example-user' && url.searchParams.get('tab') === 'repositories') {
    return renamed(fixture('repos-tab'), {
      'example-user/Spoon-Knife': 'example-user/toolkit-000',
      'example-user/Hello-World': 'example-user/toolkit-001',
    });
  }
  // Round 3: the user's own fork (toolkit-001 of the mock is one) and its upstream.
  const repoPages = ['/example-org/atlas-00000', FORK_PATH, UPSTREAM_PATH];
  return repoPages.includes(url.pathname)
    ? renamed(fixture('repo-page'), { 'example-user/Hello-World': url.pathname.slice(1) })
    : null;
}

function hosts(page: Page, kind?: string) {
  return page.locator(
    kind === undefined ? '[data-repo-organizer]' : `[data-repo-organizer="${kind}"]`,
  );
}

test('shows the injected ui on the three surfaces, lists a missing anchor, and hides', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const site = await context.newPage();

  // The stars tab: a badge under each starred card of the library, with its star date.
  await site.goto(STARS);
  await expect(hosts(site, 'badge')).toHaveCount(2);
  await expect(hosts(site, 'toolbar')).toHaveCount(1);
  // React renders inside each closed root after the host is placed: poll the text.
  const texts = (kind: string) => async () => (await pieceTexts(site, kind)).join(' | ');
  const starred = async () =>
    (await pieceTexts(site, 'badge')).filter((text) => text.includes('Starred')).length;
  await expect.poll(starred).toBe(2);
  await expect.poll(texts('badge')).toContain(en['inject.badge.untagged']);
  await expect.poll(texts('toolbar')).toContain('2 repos on this page');

  // The repositories tab: a badge under each owned card of the library.
  await site.goto(REPOS);
  await expect(hosts(site, 'badge')).toHaveCount(2);

  // A repository page of the library: the panel before GitHub's React root (code review M3). D56
  // (the user's item 16): closed, it says at once that the repository is in the library.
  await site.goto(REPO);
  await expect(hosts(site, 'panel')).toHaveCount(1);
  await expect.poll(texts('panel')).toContain(en['inject.panel.open']);
  // Code review P-L3: the state's part exactly, not a search in the whole text.
  const state = () => partTexts(site, 'panel', 'ro-state-part');
  await expect.poll(state).toEqual([en['inject.state.inLibrary']]);

  // The user's item 17: the own fork's page says how it stands, and its upstream's page that the
  // user has a fork of it (the check runs after the first full sync).
  const behind = 'Behind by 2 commits';
  await expect(async () => {
    await site.goto(`https://github.com${FORK_PATH}`);
    await expect.poll(texts('panel'), { timeout: 3000 }).toContain(behind);
  }).toPass({ timeout: 30_000 });
  await site.goto(`https://github.com${UPSTREAM_PATH}`);
  await expect.poll(state).toEqual([en['inject.state.notInLibrary'], `You have a fork: ${behind}`]);

  // DOM drift: no anchor, so the page stays as it was, and Diagnostics lists the problem.
  await site.goto(DRIFT);
  await page.goto(extensionPage(extensionId, '/dashboard.html#/settings'));
  const diagnostics = page.getByRole('list', { name: en['settings.diagnostics.title'] });
  await expect(async () => {
    await page.reload();
    await expect(diagnostics).toContainText(en['settings.diagnostics.anchor.repo-cards']);
  }).toPass({ timeout: 15_000 });
  await expect(diagnostics).toContainText(en['settings.diagnostics.surface.stars-tab']);
  await expect(hosts(site)).toHaveCount(0);

  // Hide: everything leaves at once, only "Show" stays, also after a reload; Show brings it back.
  await site.goto(STARS);
  await expect(hosts(site, 'badge')).toHaveCount(2);
  await clickButton(site, en['inject.hide']);
  await expect(hosts(site, 'show')).toHaveCount(1);
  await expect(hosts(site, 'badge')).toHaveCount(0);
  await expect(hosts(site, 'toolbar')).toHaveCount(0);
  await site.reload();
  await expect(hosts(site, 'show')).toHaveCount(1);
  await expect(hosts(site, 'badge')).toHaveCount(0);
  await clickButton(site, en['inject.show']);
  await expect(hosts(site, 'badge')).toHaveCount(2);
  await expect(hosts(site, 'show')).toHaveCount(0);
  await expect.poll(texts('toolbar')).toContain('2 repos on this page');
});

/**
 * The host's own computed opacity, filter, blend mode and zoom, and (security review LOW-6) its
 * outline, mask box image, width and the content of its ::before.
 */
function drawnAs(page: Page) {
  return hosts(page, 'panel').evaluate((host) => {
    const style = getComputedStyle(host);
    return [
      style.opacity,
      style.filter,
      style.mixBlendMode,
      style.zoom,
      style.outlineStyle,
      style.getPropertyValue('-webkit-mask-box-image-source'),
      String(host.getBoundingClientRect().width > 100),
      getComputedStyle(host, '::before').content,
    ];
  });
}

const DRAWN_AS_IS = ['1', 'none', 'normal', '1', 'none', 'none', 'true', 'none'];

/**
 * Security review LOW-4: rules that would erase our colors if they could name our properties; with
 * the panel's own colors of D65 (its background and frame, and the light blue of its main action).
 */
const ERASING_PROPERTIES = [
  '--ro-ink',
  '--ro-surf',
  '--ro-line',
  '--ro-mark',
  '--ro-panel-bg',
  '--ro-panel-line',
  '--ro-accent',
  '--ro-accent-ink',
]
  .map(
    (name) =>
      `@property ${name} { syntax: '<color>'; inherits: false; initial-value: transparent; }`,
  )
  .join('\n');

test('keeps a host opaque, and opens no details under a parent the page hid', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  const typesSent = await recordMessageTypes(worker);
  const site = await context.newPage();
  await site.goto(REPO);
  await expect(hosts(site, 'panel')).toHaveCount(1);
  const panelText = async () => (await pieceTexts(site, 'panel')).join(' | ');
  await expect.poll(panelText).toContain(en['inject.panel.open']);

  // The page's important rules and the host's inline important style lose to the :host pins.
  await site.addStyleTag({
    content:
      '[data-repo-organizer] { opacity: 0 !important; filter: blur(8px) !important; ' +
      'mix-blend-mode: multiply !important; outline: 4000px solid red !important; ' +
      'outline-offset: -2000px !important; width: 1px !important; overflow: hidden !important; ' +
      '-webkit-mask-box-image: linear-gradient(transparent, transparent) !important; }\n' +
      "[data-repo-organizer]::before { content: 'Click here' !important; }\n" +
      ERASING_PROPERTIES,
  });
  await hosts(site, 'panel').evaluate((host) => {
    host.setAttribute('style', 'opacity: 0 !important; zoom: 0.05 !important');
  });
  expect(await drawnAs(site)).toEqual(DRAWN_AS_IS);
  // LOW-4: the page's @property rules name properties our sheet does not use this load, so the
  // text, the surface and the lines keep their colors, and the main action its light blue (D65).
  const transparent = 'rgba(0, 0, 0, 0)';
  const [color, fill] = await buttonStyle(site, en['inject.panel.open'], [
    'color',
    'background-color',
  ]);
  const [surface, line] = await pieceStyle(site, 'panel', 'ro-panel', [
    'background-color',
    'border-top-color',
  ]);
  expect([color, fill, surface, line]).not.toContain(transparent);

  // A parent made invisible is no rule of the host: the gate reads it, refuses the click, and
  // says why (code review M1).
  await hosts(site, 'panel').evaluate((host) => {
    host.parentElement?.setAttribute('style', 'filter: opacity(0)');
  });
  await clickButton(site, en['inject.panel.open']);
  await expect.poll(panelText).toContain(en['errors.inject.hiddenHost']);
  expect(await typesSent()).not.toContain('annotations/get');
  expect(await panelText()).toContain(en['inject.panel.open']);

  // Code review M1: what real pages and extensions do still opens the details: a dark filter and
  // a zoom on html, and a parent with will-change, containment, a sticky position, a little
  // transparency and an identity transform.
  await hosts(site, 'panel').evaluate((host) => {
    host.parentElement?.setAttribute(
      'style',
      'will-change: transform; contain: layout; position: sticky; top: 0; opacity: 0.95; ' +
        'transform: translateZ(0)',
    );
    document.documentElement.setAttribute(
      'style',
      'filter: invert(1) hue-rotate(180deg); zoom: 0.9',
    );
  });
  await clickButton(site, en['inject.panel.open']);
  await expect.poll(typesSent).toContain('annotations/get');
  await expect.poll(panelText).toContain(en['inject.panel.close']);
});

// D59 (try-out 2026-11-12, the user's choice): outside the library the head offers "Save in
// extension" and no details; in it, "Edit in dashboard", and its tags at once, on a fresh load.
test('shows a tag of the library in the closed head, and Save in extension outside it', async ({
  context,
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const site = await context.newPage();
  const panelText = async () => (await pieceTexts(site, 'panel')).join(' | ');

  await site.goto(`https://github.com${UPSTREAM_PATH}`);
  await expect.poll(panelText).toContain(en['inject.saved.add']);
  expect(await panelText()).not.toContain(en['inject.panel.open']);

  await site.goto(REPO);
  await expect.poll(panelText).toContain(en['inject.panel.edit']);
  await clickButton(site, en['inject.panel.open']);
  await expect.poll(panelText).toContain(en['inject.tags.title']);
  await clickButton(site, en['inject.tags.addLabel']);
  await site.keyboard.type('e2e-head');
  const create = createTranslator('en')('inject.tags.create', { name: 'e2e-head' });
  await expect(async () => {
    await clickButton(site, create);
  }).toPass({ timeout: 10_000 });

  // A fresh load: the closed head shows the new tag before any click.
  await expect(async () => {
    await site.reload();
    await expect.poll(panelText, { timeout: 3000 }).toContain('e2e-head');
  }).toPass({ timeout: 20_000 });
  expect(await panelText()).not.toContain(en['inject.panel.close']);
  expect(await partTexts(site, 'panel', 'ro-state-part')).toEqual([en['inject.state.inLibrary']]);
});
