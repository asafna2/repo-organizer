// T8.09 (Phase 8 screens), in Chromium: the settings walk the three steps of turning Gist sync on,
// with a token connected against the local mock of GitHub, up to the confirmation, where "Turn on
// and check now" waits for the "a secret gist is not private" box (the check itself, against a
// real gist, is T8.11). And a note left to review is resolved on its screen: the conflict copy is
// written straight into the extension's database, as a sync would have left it.
import type { Worker } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect, extensionPage, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, openInEnglish } from './onboarding';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub({ starred: 3, owned: 1, privateOwned: 0 });
});

test.afterAll(async () => {
  await github?.close();
});

test('walks the steps of turning Gist sync on, up to the confirmation', async ({
  page,
  extensionId,
}) => {
  await connectMockToken(page, extensionId);
  await page.goto(extensionPage(extensionId, '/dashboard.html#/settings'));
  const section = page.getByRole('region', { name: en['gistUi.title'] });
  await expect(section.getByRole('heading', { name: en['gistUi.what.title'] })).toBeVisible();

  await section.getByRole('button', { name: en['gistUi.next'] }).click();
  await expect(section.getByRole('heading', { name: en['gistUi.token.title'] })).toBeFocused();
  await section.getByRole('button', { name: en['gistUi.next'] }).click();
  await expect(section.getByRole('heading', { name: en['gistUi.confirm.title'] })).toBeFocused();
  const enable = section.getByRole('button', { name: en['gistUi.enable'] });
  await expect(enable).toBeDisabled();
  await section.getByRole('checkbox', { name: en['gistUi.ack'] }).check();

  await expect(enable).toBeEnabled();
  const box = await enable.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});

async function seedConflict(worker: Worker): Promise<void> {
  await worker.evaluate(async () => {
    const settled = (request: IDBRequest | IDBTransaction, done: string) =>
      new Promise<unknown>((resolve, reject) => {
        request.addEventListener(done, () => {
          resolve('result' in request ? request.result : undefined);
        });
        request.addEventListener('error', () => {
          reject(new Error('IndexedDB refused the seed.'));
        });
      });
    const db = (await settled(indexedDB.open('repo-organizer'), 'success')) as IDBDatabase;
    const at = new Date().toISOString();
    const write = db.transaction(['notes', 'noteConflicts'], 'readwrite');
    write.objectStore('notes').put({
      repoId: 4242,
      body: 'Written on this device',
      updatedAt: at,
      deletedAt: null,
      deviceId: 'device-e2e',
    });
    write.objectStore('noteConflicts').put({
      id: 'e2e-conflict-1',
      repoId: 4242,
      body: 'Written on the other device',
      lost: { updatedAt: at, deviceId: 'device-other' },
      won: { updatedAt: at, deviceId: 'device-e2e' },
      detectedAt: at,
    });
    await settled(write, 'complete');
    db.close();
  });
}

test('resolves a note left to review on its screen', async ({ page, context, extensionId }) => {
  await openInEnglish(page, extensionId);
  const [worker] = context.serviceWorkers();
  if (worker === undefined) {
    throw new Error('The service worker is not running.');
  }
  await seedConflict(worker);
  await page.goto(extensionPage(extensionId, '/dashboard.html#/conflicts'));

  const card = page.getByRole('region', { name: /4242/u });
  await expect(card.getByRole('group', { name: en['gistUi.notes.current'] })).toContainText(
    'Written on this device',
  );
  await expect(card.getByRole('group', { name: en['gistUi.notes.other'] })).toContainText(
    'Written on the other device',
  );
  await card.getByRole('button', { name: en['gistUi.notes.take'] }).click();

  await expect(page.getByText(en['gistUi.notes.empty'])).toBeVisible();
  // UI review: the note itself now holds the other device's text.
  expect(await noteBody(worker, 4242)).toBe('Written on the other device');
});

async function noteBody(worker: Worker, repoId: number): Promise<string | null> {
  return worker.evaluate(async (id) => {
    const open = indexedDB.open('repo-organizer');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.addEventListener('success', () => {
        resolve(open.result);
      });
      open.addEventListener('error', () => {
        reject(new Error('IndexedDB did not open.'));
      });
    });
    const read = db.transaction(['notes'], 'readonly').objectStore('notes').get(id);
    const note = await new Promise<{ body: string } | undefined>((resolve) => {
      read.addEventListener('success', () => {
        resolve(read.result as { body: string } | undefined);
      });
    });
    db.close();
    return note?.body ?? null;
  }, repoId);
}
