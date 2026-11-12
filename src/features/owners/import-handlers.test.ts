// T7.23 (FR-19, PRD 3.2, 3.10): the owner import, from extension pages only (security review M3:
// a compromised github.com renderer can send any content script message, so the import is
// confirmed in the dashboard, never from the page). `owner/import` previews (nothing written) or
// starts a batch, after checking each chosen repository against the owner's listing from the
// API; `owner/importStatus` and `owner/undoImport` act on a batch of that owner. msw serves an
// organization or a user, and the stars go through the shared write bucket.
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { folderFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import {
  DASHBOARD_SENDER,
  FOREIGN_SENDER,
  appRouter,
  ask,
  githubSender,
} from '../../../tests/support/inject';
import { quiet, serveOwner, setupImportHarness } from '../../../tests/support/owner-import';
import { createImportHandlers } from './import-handlers';
import { ALARM_IMPORT_RESUME, createImportScheduler } from './import-scheduler';
import { createOwnerHandlers } from './owner-handlers';
import { visibleRows } from './picker-rows';

const testDb = setupTestDb();
const harness = setupImportHarness(testDb);
const ORG_PAGE = githubSender('/orgs/example-org/repositories');
const OWNER = { kind: 'owner-folder' } as const;
const NONE = { kind: 'none' } as const;

function setup(canWriteStars = true) {
  const can = () => Promise.resolve(canWriteStars);
  const imports = createImportScheduler({
    db: testDb(),
    storeDeps: harness.deps(),
    alarms: fakeBrowser.alarms,
    client: () => Promise.resolve(testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } })),
    canWriteStars: can,
    throttle: harness.throttle(),
    storage: fakeBrowser.storage.local,
    clock: harness.deps().clock,
    logger: quiet,
  });
  const deps = {
    db: testDb(),
    imports,
    rest: () => Promise.resolve(testClient()),
    viewerLogin: () => Promise.resolve('example-user'),
    canWriteStars: can,
  };
  return {
    imports,
    router: appRouter({ ...createOwnerHandlers(deps), ...createImportHandlers(deps) }),
  };
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

async function live(db: RepoOrganizerDb) {
  const count = async (table: 'savedRepos' | 'folderItems' | 'folders' | 'importBatches') =>
    (await db[table].toArray()).filter(isLive).length;
  return {
    batches: await count('importBatches'),
    saved: await count('savedRepos'),
    members: await count('folderItems'),
    folders: await count('folders'),
    starred: (await db.repos.toArray()).filter((row) => row.sources.starred).length,
  };
}

const NOTHING = { batches: 0, saved: 0, members: 0, folders: 0, starred: 0 };

describe('owner/import', () => {
  it('previews an organization import and writes nothing', async () => {
    const owner = serveOwner('example-org', 'Organization', 5);
    harness.starEndpoint();
    const { router } = setup();
    const now = harness.deps().clock.now();

    const answer = await ask(router, DASHBOARD_SENDER, 'owner/import', {
      login: 'example-org',
      mode: 'preview',
      items: [
        { id: 1, action: 'star', target: OWNER },
        { id: 4, action: 'save', target: OWNER },
        { id: 5, action: 'save', target: NONE },
      ],
    });

    expect(answer).toEqual({
      success: true,
      data: {
        preview: {
          counts: { star: 1, save: 2, skipped: 0, downgraded: 0 },
          createFolders: ['example-org'],
          reuseFolder: null,
          canWriteStars: true,
          estimatedDoneAt: iso(now),
        },
        status: null,
      },
    });
    expect(owner.lists()[0]).toMatch(/^\/orgs\/example-org\/repos\?type=public&/);
    expect(await live(testDb())).toEqual(NOTHING);
    expect(harness.requests()).toEqual([]);
  });

  // The user's question (2026-11-12): a top-level folder of the owner's name is filled, not
  // doubled (D47), and the preview names it as the existing folder instead of a new one.
  it('previews the existing top-level folder of the owner name as reused, creating none', async () => {
    serveOwner('example-org', 'Organization', 2);
    await testDb().folders.put(folderFixture('mine', { name: 'Example-Org' }));
    const { router } = setup();

    const answer = await ask(router, DASHBOARD_SENDER, 'owner/import', {
      login: 'example-org',
      mode: 'preview',
      items: [{ id: 1, action: 'save', target: OWNER }],
    });

    expect(answer).toMatchObject({
      success: true,
      data: { preview: { createFolders: [], reuseFolder: 'example-org' }, status: null },
    });
    expect(await live(testDb())).toEqual({ ...NOTHING, folders: 1 });
  });

  it('imports the repositories of a user, then undo leaves no new star, save or folder', async () => {
    const owner = serveOwner('example-dev', 'User', 3);
    harness.starEndpoint();
    const { router, imports } = setup();
    const page = DASHBOARD_SENDER;

    const started = await ask(router, page, 'owner/import', {
      login: 'example-dev',
      mode: 'start',
      items: [
        { id: 1, action: 'star', target: OWNER },
        { id: 2, action: 'save', target: OWNER },
      ],
    });
    expect(started).toMatchObject({
      success: true,
      data: {
        preview: { counts: { star: 1, save: 1 }, createFolders: ['example-dev'] },
        status: {
          ownerLogin: 'example-dev',
          state: 'running',
          counts: { starPending: 1, starDone: 0, saveDone: 1 },
          canUndo: false,
          undoBlockedBy: 'errors.ownerImport.pending',
        },
      },
    });
    expect(owner.lists()[0]).toMatch(/^\/users\/example-dev\/repos\?type=owner&/);
    await imports.idle();

    const status = await ask(router, page, 'owner/importStatus', { login: 'example-dev' });
    expect(status).toMatchObject({
      success: true,
      data: {
        status: {
          state: 'done',
          counts: { starPending: 0, starDone: 1, starFailed: 0, saveDone: 1, skipped: 0 },
          createdFolders: 1,
          canUndo: true,
          undoBlockedBy: null,
        },
      },
    });
    expect(await live(testDb())).toMatchObject({ saved: 1, members: 2, folders: 1, starred: 1 });

    const { batchId } = (status as { data: { status: { batchId: string } } }).data.status;
    const undo = await ask(router, page, 'owner/undoImport', { login: 'example-dev', batchId });
    expect(undo).toMatchObject({ success: true, data: { status: { state: 'undoing' } } });
    await imports.idle();

    expect(
      await ask(router, page, 'owner/importStatus', { login: 'example-dev', batchId }),
    ).toMatchObject({ success: true, data: { status: { state: 'undone', canUndo: false } } });
    expect(harness.requests().map((request) => request.method)).toEqual(['PUT', 'DELETE']);
    expect(await live(testDb())).toEqual({ ...NOTHING, batches: 1 });
  });

  it('reports a partial failure: the rest is starred and the batch can be undone', async () => {
    serveOwner('example-org', 'Organization', 3);
    harness.starEndpoint({ 'PUT example-org/repo-2': 422 });
    const { router, imports } = setup();
    const items = [1, 2, 3].map((id) => ({ id, action: 'star', target: NONE }));

    await ask(router, DASHBOARD_SENDER, 'owner/import', {
      login: 'example-org',
      mode: 'start',
      items,
    });
    await imports.idle();

    expect(
      await ask(router, DASHBOARD_SENDER, 'owner/importStatus', { login: 'example-org' }),
    ).toMatchObject({
      data: { status: { state: 'done', counts: { starDone: 2, starFailed: 1 }, canUndo: true } },
    });
  });

  it('waits after a 403 secondary limit, and says when the next write may go', async () => {
    serveOwner('example-org', 'Organization', 2);
    const limited = {
      status: 403,
      message: 'You have exceeded a secondary rate limit.',
      headers: { 'retry-after': '30' },
    };
    harness.starEndpoint({ 'PUT example-org/repo-2': limited });
    const { router, imports } = setup();
    const now = harness.deps().clock.now();
    const items = [1, 2].map((id) => ({ id, action: 'star', target: NONE }));

    await ask(router, DASHBOARD_SENDER, 'owner/import', {
      login: 'example-org',
      mode: 'start',
      items,
    });
    await imports.idle();

    expect(
      await ask(router, DASHBOARD_SENDER, 'owner/importStatus', { login: 'example-org' }),
    ).toMatchObject({
      data: {
        status: {
          state: 'waiting',
          counts: { starDone: 1, starPending: 1 },
          nextWriteAt: iso(now + 1000 + 60_000),
          undoBlockedBy: 'errors.ownerImport.pending',
        },
      },
    });
    expect(await fakeBrowser.alarms.get(ALARM_IMPORT_RESUME)).toMatchObject({
      scheduledTime: now + 1000 + 60_000,
    });
  });

  it('saves instead of starring without Starring write, and never asks GitHub to star', async () => {
    serveOwner('example-org', 'Organization', 2);
    harness.starEndpoint();
    const { router, imports } = setup(false);
    const items = [1, 2].map((id) => ({ id, action: 'star', target: NONE }));

    const started = await ask(router, DASHBOARD_SENDER, 'owner/import', {
      login: 'example-org',
      mode: 'start',
      items,
    });
    await imports.idle();

    expect(started).toMatchObject({
      data: { preview: { counts: { star: 0, save: 2, downgraded: 2 }, canWriteStars: false } },
    });
    expect(harness.requests()).toEqual([]);
    expect(await live(testDb())).toMatchObject({ saved: 2, starred: 0 });
  });

  it('refuses a repository the owner does not list, and writes nothing', async () => {
    serveOwner('example-org', 'Organization', 2);
    const { router } = setup();

    expect(
      await ask(router, DASHBOARD_SENDER, 'owner/import', {
        login: 'example-org',
        mode: 'start',
        items: [{ id: 99, action: 'save', target: NONE }],
      }),
    ).toEqual({ success: false, error: 'errors.ownerImport.notListed' });
    expect(await live(testDb())).toEqual(NOTHING);
  });

  it('refuses the content script for all three, even on that owner page (security review M3)', async () => {
    serveOwner('example-org', 'Organization', 2);
    harness.starEndpoint();
    const { router, imports } = setup();
    const start = {
      login: 'example-org',
      mode: 'start',
      items: [{ id: 1, action: 'save', target: NONE }],
    };
    const forbidden = { success: false, error: 'errors.messaging.forbidden' };

    expect(await ask(router, ORG_PAGE, 'owner/import', start)).toEqual(forbidden);
    expect(await ask(router, ORG_PAGE, 'owner/import', { ...start, mode: 'preview' })).toEqual(
      forbidden,
    );
    await ask(router, DASHBOARD_SENDER, 'owner/import', start);
    await imports.idle();
    const [batch] = await testDb().importBatches.toArray();
    const batchId = batch?.id ?? '';
    expect(
      await ask(router, ORG_PAGE, 'owner/importStatus', { login: 'example-org', batchId }),
    ).toEqual(forbidden);
    expect(
      await ask(router, ORG_PAGE, 'owner/undoImport', { login: 'example-org', batchId }),
    ).toEqual(forbidden);
    expect(
      await ask(router, FOREIGN_SENDER, 'owner/importStatus', { login: 'example-org' }),
    ).toEqual(forbidden);
    expect(await live(testDb())).toMatchObject({ batches: 1, saved: 1 });
  });

  it('acts only on a batch of the owner named', async () => {
    serveOwner('example-org', 'Organization', 2);
    harness.starEndpoint();
    const { router, imports } = setup();
    await ask(router, DASHBOARD_SENDER, 'owner/import', {
      login: 'example-org',
      mode: 'start',
      items: [{ id: 1, action: 'save', target: NONE }],
    });
    await imports.idle();
    const [batch] = await testDb().importBatches.toArray();
    const other = DASHBOARD_SENDER;

    expect(await ask(router, other, 'owner/importStatus', { login: 'someone-else' })).toEqual({
      success: true,
      data: { status: null },
    });
    expect(
      await ask(router, other, 'owner/importStatus', {
        login: 'someone-else',
        batchId: batch?.id,
      }),
    ).toEqual({ success: true, data: { status: null } });
    expect(
      await ask(router, other, 'owner/undoImport', { login: 'someone-else', batchId: batch?.id }),
    ).toEqual({ success: false, error: 'errors.ownerImport.batchNotFound' });
  });
});

describe('the picker rows (D46)', () => {
  it('hides forks and archived repositories by default and counts them', async () => {
    serveOwner('example-org', 'Organization', 6, { forks: [2, 5], archived: [3, 5] });
    const { router } = setup();

    const listed = await ask(router, DASHBOARD_SENDER, 'owner/listRepos', {
      login: 'example-org',
      page: 1,
    });
    const { rows, canWriteStars } = (
      listed as { data: { rows: Parameters<typeof visibleRows>[0]; canWriteStars: boolean } }
    ).data;

    expect(canWriteStars).toBe(true);
    const hidden = visibleRows(rows, false);
    expect(hidden.rows.map((row) => row.id)).toEqual([1, 4, 6]);
    expect([hidden.hidden, hidden.forks, hidden.archived]).toEqual([3, 2, 2]);
    expect(visibleRows(rows, true)).toMatchObject({ hidden: 0, forks: 2, archived: 2 });
    expect(visibleRows(rows, true).rows).toHaveLength(6);
  });
});
