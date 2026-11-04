// T7.11 against the github-dom fixtures, served for https://github.com by `context.route`, and the
// local mock API: the injected UI shows badges on the viewer's stars tab and repositories tab and
// the panel of a repository page; a page whose anchors are missing stays exactly as it was and the
// problem is listed in Diagnostics; "Hide" removes everything at once (only "Show" stays, also
// after a reload) and "Show" brings it back. The fixtures name other repositories, so the route
// renames them to repositories of the mock library; a card outside the library gets no badge.
import type { BrowserContext, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { en } from '../../src/shared/i18n/en';
import { clickButton, pieceTexts } from './closed-shadow';
import { expect, extensionPage, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;
const STARS = 'https://github.com/example-user?tab=stars';
const REPOS = 'https://github.com/example-user?tab=repositories';
const REPO = 'https://github.com/example-org/atlas-00000';
const DRIFT = 'https://github.com/example-user?tab=stars&drift=1';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function fixture(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`../fixtures/github-dom/${name}.html`, import.meta.url)),
    'utf8',
  );
}

function renamed(html: string, names: Readonly<Record<string, string>>): string {
  return Object.entries(names).reduce((text, [from, to]) => text.replaceAll(from, to), html);
}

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
  return url.pathname === '/example-org/atlas-00000'
    ? renamed(fixture('repo-page'), { 'example-user/Hello-World': 'example-org/atlas-00000' })
    : null;
}

async function serveGitHub(context: BrowserContext): Promise<void> {
  await context.route('https://github.com/**', async (route) => {
    const body = pageFor(new URL(route.request().url()));
    await (body === null
      ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' })
      : route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body }));
  });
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
  await serveGitHub(context);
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

  // A repository page of the library: the panel after its header, with the summary.
  await site.goto(REPO);
  await expect(hosts(site, 'panel')).toHaveCount(1);
  await expect.poll(texts('panel')).toContain(en['inject.panel.open']);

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
