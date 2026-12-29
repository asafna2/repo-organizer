// 2026-12-28, code review of the README shots: a link title longer than the open panel, such as a
// page title saved from a tab, is cut with an ellipsis inside its row, and the row keeps its
// rename button, at 400px and at 800px. Before, the button that opens the link kept the whole
// title as its smallest width, so the row ran on past the panel and took the rename button out.
import type { Page } from '@playwright/test';
import { LINK_TITLE_MAX } from '../../src/features/links/link-schema';
import { en } from '../../src/shared/i18n/en';
import { createTranslator } from '../../src/shared/i18n/translate';
import { buttonBox, clickButton, pieceBox, pieceTexts, type InnerBox } from './closed-shadow';
import { sidewaysScroll } from './direction-checks';
import { expect, test } from './fixtures';
import { fixture, renamed, serveGitHub } from './github-pages';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';
import { seedOrganized } from './seed-user-data';

const DATASET = { starred: 3, owned: 2 };
const COUNT = DATASET.starred + DATASET.owned;
const REPO_PATH = '/example-org/atlas-00000';
/** A page title as a tab gives it, within the limit of a link title and longer than any panel. */
const LONG_TITLE = `${'A page title that goes on and on, '.repeat(5)}and it ends right here`;
const LINK = { url: 'https://docs.example.test/atlas/long', title: LONG_TITLE };

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

function pageFor(url: URL): string | null {
  return url.pathname === REPO_PATH
    ? renamed(fixture('repo-page'), { 'example-user/Hello-World': REPO_PATH.slice(1) })
    : null;
}

/** Whether `inner` lies across no side of `outer`, half a pixel aside. */
function across(inner: InnerBox, outer: InnerBox): boolean {
  const slack = 0.5;
  return inner.left >= outer.left - slack && inner.right <= outer.right + slack;
}

/**
 * Whether the title is cut, the rename button lies inside the row and the row inside the panel.
 * An error while the details load reads as its message, so the poll goes on.
 */
async function fits(site: Page): Promise<readonly boolean[] | string> {
  const rename = createTranslator('en')('inject.links.rename', { title: LONG_TITLE });
  try {
    const row = await pieceBox(site, 'panel', 'ro-link-item');
    return [
      (await pieceBox(site, 'panel', 'ro-link-title')).cut,
      across(await buttonBox(site, rename), row),
      across(row, await pieceBox(site, 'panel', 'ro-panel')),
    ];
  } catch (error) {
    return String(error);
  }
}

async function panelText(site: Page): Promise<string> {
  return (await pieceTexts(site, 'panel')).join(' ');
}

/** Opens the details at `width` and checks the row of the long link. */
async function expectCutAt(site: Page, width: number): Promise<void> {
  await site.setViewportSize({ width, height: 900 });
  await site.goto(`https://github.com${REPO_PATH}`);
  await expect.poll(() => panelText(site)).toContain(en['inject.panel.open']);
  await clickButton(site, en['inject.panel.open']);
  await expect.poll(() => panelText(site)).toContain(en['inject.panel.close']);
  await expect
    .poll(() => fits(site), { message: `the title cut, its row whole, at ${width}px` })
    .toEqual([true, true, true]);
  expect(await sidewaysScroll(site), `no sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
}

test('cuts a long link title in the open panel and keeps its rename button in the row', async ({
  context,
  page,
  extensionId,
}) => {
  expect(LONG_TITLE.length).toBeLessThanOrEqual(LINK_TITLE_MAX);
  await serveGitHub(context, pageFor);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await seedOrganized(worker, {
    fullName: REPO_PATH.slice(1),
    folders: [],
    tags: [],
    note: null,
    links: [LINK],
  });
  const site = await context.newPage();
  await expectCutAt(site, 400);
  await expectCutAt(site, 800);
});
