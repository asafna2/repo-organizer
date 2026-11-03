// Phase 3 UI review L11 and M3: the links of a repository from the keyboard alone, in Chromium,
// where React moving a list item blurs it. Links are added with Enter, moved with Enter on the
// focused move button (the focus stays on it, and goes to the other direction at the end), and a
// removal gives the focus to a neighbouring link. All against the local mock server.
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 6, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

test('adds, moves and removes links from the keyboard, and the focus stays', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const links = details.getByRole('region', { name: en['details.links'] });
  const url = links.getByRole('textbox', { name: en['links.url'] });

  await url.focus();
  for (const [address, title] of [
    ['example.com/a', 'Alpha'],
    ['example.com/b', 'Beta'],
    ['example.com/c', 'Gamma'],
  ] as const) {
    await page.keyboard.type(address);
    await page.keyboard.press('Tab');
    await page.keyboard.type(title);
    await page.keyboard.press('Enter');
    await expect(links.getByRole('link', { name: new RegExp(title, 'u') })).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(url).toBeFocused();
  }

  const down = links.getByRole('button', { name: /Move .?Alpha.? down/u });
  await down.focus();
  await page.keyboard.press('Enter');
  await expect(links.getByRole('link').nth(1)).toContainText('Alpha');
  await expect(down).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(links.getByRole('link').nth(2)).toContainText('Alpha');
  await expect(links.getByRole('button', { name: /Move .?Alpha.? up/u })).toBeFocused();

  await links.getByRole('button', { name: /Remove the link .?Alpha/u }).focus();
  await page.keyboard.press('Enter');
  await expect(links.getByRole('link')).toHaveCount(2);
  await expect(links.getByRole('link', { name: /Gamma/u })).toBeFocused();
});
