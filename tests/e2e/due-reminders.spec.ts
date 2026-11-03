// T5.09, FR-08, PRD 3.6: a follow-up whose time has come shows on the extension icon's badge
// (the notifications permission is optional and not granted here, so the badge is the reminder),
// and snoozing it in the follow-up view (#/due) takes it off. The badge is read in the service
// worker, where the extension's action lives. All against the local mock server.
import type { Worker } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const DAY = 24 * 60 * 60_000;

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

/** `YYYY-MM-DD` of a local day: the browser reads the date field in the same zone. */
function localDate(epochMs: number): string {
  const date = new Date(epochMs);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface ActionApi {
  readonly chrome: { readonly action: { getBadgeText(details: object): Promise<string> } };
}

function badgeOf(worker: Worker): () => Promise<string> {
  return () =>
    worker.evaluate(() => (globalThis as unknown as ActionApi).chrome.action.getBadgeText({}));
}

test('an overdue follow-up shows the badge, and a snooze takes it off', async ({
  page,
  context,
  extensionId,
}) => {
  test.setTimeout(120_000);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const badge = badgeOf(worker);
  await expect.poll(badge).toBe('');

  // Open the first card and give it a follow-up date two days ago: it is overdue at once.
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const section = details.getByRole('region', { name: en['followUps.section.title'] });
  await section.getByLabel(en['followUps.picker.reason']).fill('Check the release notes');
  await section.getByLabel(en['followUps.picker.date']).fill(localDate(Date.now() - 2 * DAY));
  await section.getByRole('button', { name: en['followUps.picker.set'] }).click();
  await expect.poll(badge).toBe('1');
  await expect(section.getByText('2 days overdue')).toBeVisible();

  // The sidebar counts it as overdue and opens the follow-up view, where a snooze moves it on.
  const views = page.getByRole('navigation', { name: en['folders.views'] });
  const entry = views.getByRole('button', { name: /^Follow-up/u });
  await expect(entry).toContainText('1 overdue');
  await entry.click();
  await expect(page.getByRole('heading', { level: 1, name: en['due.title'] })).toBeVisible();
  const overdue = page.getByRole('region', { name: en['due.group.overdue'] });
  await expect(overdue).toContainText('Check the release notes');
  await overdue.getByRole('button', { name: en['followUps.snooze'] }).click();
  await overdue.getByRole('button', { name: en['followUps.pick.tomorrow'] }).click();

  await expect.poll(badge).toBe('');
  await expect(page.getByRole('region', { name: en['due.group.overdue'] })).toHaveCount(0);
  await expect(page.getByRole('region', { name: en['due.group.week'] })).toContainText(
    'Check the release notes',
  );
  await expect(entry).not.toContainText('overdue');
});
