// T5.09, FR-08, PRD 3.6: a follow-up whose time has come shows on the extension icon's badge
// (the notifications permission is optional and not granted here, so the badge is the reminder),
// and snoozing it in the follow-up view (#/due) takes it off. Phase 5 review M3: the worker's own
// path runs too. The page clears the badge and sets `followups:next` a second ahead; only the
// background listens to alarms, so only its check (runCheck) can set the badge back. The badge and
// the alarms are read through the dashboard page, which has the same APIs and never goes stale
// as a captured service worker handle can. All against the local mock server.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 3, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const DAY = 24 * 60 * 60_000;
/** Chromium may clamp a short alarm of an unpacked extension; the poll waits past that. */
const ALARM_WAIT_MS = 45_000;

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

interface ExtensionApi {
  readonly chrome: {
    readonly action: {
      getBadgeText(details: object): Promise<string>;
      setBadgeText(details: { readonly text: string }): Promise<void>;
    };
    readonly alarms: {
      create(name: string, info: { readonly when: number }): Promise<void>;
      get(name: string): Promise<{ readonly periodInMinutes?: number } | undefined>;
    };
  };
}

function badgeOf(page: Page): () => Promise<string> {
  return () =>
    page.evaluate(() => (globalThis as unknown as ExtensionApi).chrome.action.getBadgeText({}));
}

/** Clears the badge and wakes the worker's check with `followups:next` a second from now. */
async function wakeWorkerCheck(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const { chrome } = globalThis as unknown as ExtensionApi;
    await chrome.action.setBadgeText({ text: '' });
    await chrome.alarms.create('followups:next', { when: Date.now() + 1000 });
  });
}

test('an overdue follow-up shows the badge, and a snooze takes it off', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(150_000);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const badge = badgeOf(page);
  await expect.poll(badge).toBe('');

  // Open the first card and give it a follow-up at noon three days ago: it is overdue at once.
  await page.locator('[data-nav-index="0"]').focus();
  await page.keyboard.press('Enter');
  const details = page.getByRole('complementary', { name: en['details.label'] });
  const section = details.getByRole('region', { name: en['followUps.section.title'] });
  await section.getByLabel(en['followUps.picker.reason']).fill('Check the release notes');
  await section.getByLabel(en['followUps.picker.date']).fill(localDate(Date.now() - 3 * DAY));
  await section.getByLabel(en['followUps.picker.time']).fill('12:00');
  await section.getByRole('button', { name: en['followUps.picker.set'] }).click();
  await expect.poll(badge).toBe('1');
  await expect(section.getByText(/days overdue/u)).toBeVisible();

  // The worker's alarm path: only its check can set the cleared badge again.
  await wakeWorkerCheck(page);
  await expect.poll(badge, { timeout: ALARM_WAIT_MS }).toBe('1');
  const check = await page.evaluate(() =>
    (globalThis as unknown as ExtensionApi).chrome.alarms.get('followups:check'),
  );
  expect(check?.periodInMinutes).toBe(15);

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
