// D62 (R2-R8, R14) against the local mock GitHub, in Hebrew and in English: a user with tags, a
// note, a link and a folder turns the backup on in the settings (a real enable, which writes the
// gist), and "Sync now" writes it twice more, so GitHub keeps three revisions of it and step 2
// tells of the two earlier ones (the mock pages them as GitHub does, without rel="last"). Then
// the extension's database is wiped in place, as a browser that cleared the site
// data leaves it, while storage.local keeps the token it can no longer read. The dashboard opens
// the restore: the token again, then the backup found with its counts. Review F2: a reload comes
// back to the backup step; going on without restoring leads to the library, which says the
// backup waits on GitHub and leads back to the step; "Restore everything" then shows what came
// back, and the library has the tags back and the reminder that the token expires soon.
// The expiry comes from GitHub's header, which the mock, like GitHub, does not expose to CORS:
// the extension reads it by its host permission (the e2e build has the mock as a host).
// With RESTORE_SHOTS set, full-page screenshots of the steps and the library go to that folder.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page, Worker } from '@playwright/test';
import { en, type Messages } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import type { Locale } from '../../src/shared/i18n/locale';
import { createTranslator, type Translate } from '../../src/shared/i18n/translate';
import { formatDayMonth } from '../../src/shared/time/day-month';
import { expect, extensionPage, test } from './fixtures';
import {
  MOCK_TOKEN,
  starredItemJson,
  startMockGitHub,
  type MockGitHub,
} from './mock-github-server';
import { connectMockToken } from './onboarding';
import { seedOrganized } from './seed-user-data';

const DAY = 86_400_000;
const DATASET = { starred: 3, owned: 1 };
const COUNT = DATASET.starred + DATASET.owned;
const REPO = starredItemJson(0).repo.full_name;
const TAGS = ['restore-docs', 'restore-later'];
const NOTE = 'Check the license before using it';
const CATALOGS: Readonly<Record<Locale, Messages>> = { en, he };
/** What the seed writes; written again, newer, it makes the next sync write the gist. */
const ORGANIZED = {
  fullName: REPO,
  folders: ['Reading'],
  tags: TAGS,
  note: NOTE,
  links: [{ url: 'https://example.com/docs', title: 'Docs' }],
};
/** The revisions of the gist before the wipe: the enable's, then two more writes. */
const REVISIONS = 3;
/** What the seed wrote, in the order of the backup's tiles. */
const COUNTS = [
  ['restore.stat.tags', 2],
  ['restore.stat.notes', 1],
  ['restore.stat.links', 1],
  ['restore.stat.savedRepos', 0],
  ['restore.stat.folders', 1],
] as const;

let github: MockGitHub | null = null;
let expiresAt = 0;

/** GitHub's format of the expiry header: "2026-12-31 12:00:00 UTC". */
function githubTime(at: number): string {
  const iso = new Date(at).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
}

test.beforeEach(async () => {
  // Whole seconds, as the header carries them.
  expiresAt = Math.floor((Date.now() + 3 * DAY) / 1000) * 1000;
  github = await startMockGitHub({ ...DATASET, tokenExpiresAt: githubTime(expiresAt) });
});

test.afterEach(async () => {
  await github?.close();
  github = null;
});

interface Run {
  readonly page: Page;
  readonly locale: Locale;
  readonly c: Messages;
  readonly t: Translate;
}

async function shoot(run: Run, name: string): Promise<void> {
  const folder = process.env.RESTORE_SHOTS;
  if (folder === undefined || folder === '') {
    return;
  }
  await mkdir(folder, { recursive: true });
  await run.page.screenshot({ path: join(folder, `${run.locale}-${name}.png`), fullPage: true });
}

async function waitForRepos({ page, t }: Run): Promise<void> {
  await expect(page.getByText(t('repos.count', { count: COUNT }), { exact: true })).toBeAttached({
    timeout: 60_000,
  });
}

/** The three steps of the settings' sync section, up to "Saved to Gist". */
async function turnBackupOn({ page, c }: Run): Promise<void> {
  await page.getByRole('link', { name: c['header.settings'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: c['settings.title'] })).toBeVisible();
  const section = page.getByRole('region', { name: c['gistUi.title'] });
  await section.getByRole('button', { name: c['gistUi.next'] }).click();
  await section.getByRole('button', { name: c['gistUi.next'] }).click();
  await section.getByRole('checkbox', { name: c['gistUi.ack'] }).check();
  await section.getByRole('button', { name: c['gistUi.enable'] }).click();
  await expect(section.getByText(c['gistUi.status.synced'])).toBeVisible({ timeout: 15_000 });
}

/**
 * The same records written again, newer, then sent by "Sync now": GitHub keeps one more revision
 * of the gist, as for a later edit.
 */
async function writeAgain({ page, c }: Run, worker: Worker, revisions: number): Promise<void> {
  await seedOrganized(worker, ORGANIZED);
  const section = page.getByRole('region', { name: c['gistUi.title'] });
  await section.getByRole('button', { name: c['gistUi.syncNow'] }).click();
  await expect.poll(() => github?.gistRevisions(), { timeout: 15_000 }).toEqual([revisions]);
}

/** Clears every store of the extension's database in place: the worker's connection stays. */
async function wipeDatabase(worker: Worker): Promise<number> {
  return worker.evaluate(async () => {
    const settled = (request: IDBRequest | IDBTransaction, done: string) =>
      new Promise<unknown>((resolve, reject) => {
        request.addEventListener(done, () => {
          resolve('result' in request ? request.result : undefined);
        });
        request.addEventListener('error', () => {
          reject(new Error('IndexedDB refused the wipe.'));
        });
      });
    const db = (await settled(indexedDB.open('repo-organizer'), 'success')) as IDBDatabase;
    const names = Array.from(db.objectStoreNames);
    const wipe = db.transaction(names, 'readwrite');
    names.forEach((name) => {
      wipe.objectStore(name).clear();
    });
    await settled(wipe, 'complete');
    db.close();
    return names.length;
  });
}

/** Local calendar days from now to the expiry, as the library counts them. */
function daysToExpiry(): number {
  const day = (at: number) => {
    const date = new Date(at);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return Math.round((day(expiresAt) - day(Date.now())) / DAY);
}

/** Step 1: the data-loss heading, and the token renewed. */
async function renewToken(run: Run): Promise<void> {
  const { page, c } = run;
  await expect(page.getByText(c['restore.lost.kicker'])).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: c['restore.token.titleKnown'] }),
  ).toBeVisible();
  await shoot(run, '1-token');
  await page.getByLabel(c['token.label']).fill(MOCK_TOKEN);
  await page.getByRole('button', { name: c['token.check'] }).click();
  await expect(page.getByRole('list', { name: c['token.results'] })).toContainText('example-user');
  await page.getByRole('button', { name: c['restore.token.continue'] }).click();
}

/**
 * Step 2: the backup found, with the focus on its heading, the counts of the seed, and the
 * earlier versions GitHub keeps, with their number.
 */
async function backupFound({ page, c, t }: Run): Promise<void> {
  await expect(
    page.getByRole('heading', { level: 1, name: c['restore.backup.title'] }),
  ).toBeFocused();
  const card = page.getByRole('region', { name: c['restore.backup.label'] });
  await expect(card.getByRole('listitem')).toHaveText(
    COUNTS.map(([key, count]) => `${String(count)} ${t(key, { count })}`),
    { useInnerText: true },
  );
  await expect(
    card.getByText(t('restore.backup.versions', { count: REVISIONS - 1 }), { exact: true }),
  ).toBeVisible();
}

/** "Continue without restoring": the library says the backup waits, and leads back to step 2. */
async function skipAndComeBack(run: Run): Promise<void> {
  const { page, c } = run;
  await page.getByRole('button', { name: c['restore.backup.skip'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: c['head.all.title'] })).toBeVisible();
  const waiting = page.getByRole('status').filter({ hasText: c['restore.alert.waiting'] });
  await expect(waiting).toContainText(c['restore.alert.waitingBody']);
  await waitForRepos(run);
  await shoot(run, '5-waiting');
  await waiting.getByRole('button', { name: c['restore.alert.restore'] }).click();
  await backupFound(run);
}

/** Step 2's "Restore everything", then step 3: what came back. */
async function restoreAll(run: Run): Promise<void> {
  const { page, c, t } = run;
  await page.getByRole('button', { name: c['restore.backup.restore'] }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: c['restore.done.title'] }),
  ).toBeFocused();
  const done = page.getByRole('list', { name: c['restore.done.label'] });
  await expect(done).toContainText(c['restore.done.backupOn']);
  // Under the list: the new token's expiry, which GitHub sent in a header CORS hides.
  await expect(
    page.getByText(t('restore.done.expiry', { date: formatDayMonth(expiresAt, run.locale) })),
  ).toBeVisible();
  await expect(done).toContainText(c['restore.done.read'], { timeout: 30_000 });
  await shoot(run, '3-done');
}

for (const locale of ['he', 'en'] as const) {
  test(`brings everything back after the local data was deleted (${locale})`, async ({
    page,
    context,
    extensionId,
  }) => {
    test.setTimeout(120_000);
    const run: Run = { page, locale, c: CATALOGS[locale], t: createTranslator(locale) };
    const { c, t } = run;
    await connectMockToken(page, extensionId, locale);
    await waitForRepos(run);
    const [worker] = context.serviceWorkers();
    if (worker === undefined) {
      throw new Error('The extension has no service worker.');
    }
    await seedOrganized(worker, ORGANIZED);
    await turnBackupOn(run);
    await writeAgain(run, worker, 2);
    await writeAgain(run, worker, REVISIONS);
    const gists = github?.gistCount() ?? 0;
    expect(gists).toBeGreaterThan(0);

    expect(await wipeDatabase(worker)).toBeGreaterThan(0);
    await page.goto(extensionPage(extensionId, '/dashboard.html'));
    await renewToken(run);
    await backupFound(run);
    await shoot(run, '2-backup');
    await page.reload();
    await backupFound(run);
    await skipAndComeBack(run);
    await restoreAll(run);
    // "Restore everything" took up the gist that was there; it made no other.
    expect(github?.gistCount()).toBe(gists);

    await page.getByRole('button', { name: c['onboarding.sync.open'] }).click();
    await expect(page.getByRole('heading', { level: 1, name: c['head.all.title'] })).toBeVisible();
    await waitForRepos(run);
    const grid = page.getByRole('list', { name: c['grid.label'] });
    await expect(grid.getByText(TAGS[0] ?? '')).toBeVisible();
    await expect(grid.getByText(NOTE)).toBeVisible();
    const reminder = page.getByRole('status').filter({ hasText: c['restore.alert.expiringBody'] });
    await expect(reminder).toContainText(t('restore.alert.expiring', { count: daysToExpiry() }));
    await expect(reminder.getByRole('button', { name: c['restore.alert.renew'] })).toBeVisible();
    await expect(page.getByText(c['restore.alert.waiting'])).toHaveCount(0);
    await shoot(run, '4-library');
  });
}
