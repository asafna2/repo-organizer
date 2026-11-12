// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): the closed
// panel of a repository page shows at once whether the repository is in the library, and how a
// fork of the viewer stands: on the fork's page, and on its upstream's page ("You have a fork").
// D59 (try-out 2026-11-12, the user's choice): for a repository in the library also a summary of
// what the head draws: its first four live folders and tags, how many more (never their names,
// security review R5-M1) and whether it has a note, never the note itself. A tab gets that
// summary for at most 5 distinct repositories a minute, then membership only (R5-M1); the links
// still wait for "Show details". It serves only the repository of the sender's page.
import { describe, expect, it, vi } from 'vitest';
import { createNoteStore } from '@/features/notes/note-store';
import { createSavedStore } from '@/features/saved/saved-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import type { MessageRouter } from '@/shared/messaging/router';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { FOLDER_STAMP, folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { appRouter, ask, githubSender, seedRepos } from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createAnnotationHandlers } from './annotation-handlers';

const getDb = setupTestDb();

function router(db: RepoOrganizerDb): MessageRouter {
  const { meta, newId } = testStoreDeps(db, 'h');
  return appRouter(
    createAnnotationHandlers({
      db,
      storeDeps: { meta, newId },
      openDashboard: vi.fn(() => Promise.resolve()),
      viewerLogin: () => Promise.resolve('example-user'),
    }),
  );
}

interface Ask {
  readonly page?: string;
  readonly tabId?: number;
  readonly on?: MessageRouter;
}

function state(db: RepoOrganizerDb, fullName: string, options: Ask = {}) {
  const { page = `/${fullName}`, tabId = 1, on = router(db) } = options;
  return ask(on, githubSender(page, tabId), 'annotations/state', { fullName });
}

const BEHIND: ForkStatus = {
  repoId: 2,
  fullName: 'example-user/repo-2',
  parentFullName: 'Example-Org/Upstream',
  parentKey: 'example-org/upstream',
  state: 'behind',
  aheadBy: 0,
  behindBy: 3,
  checkedAt: '2026-11-08T09:00:00.000Z',
};

const PRIVATE_NOTE = 'A private note on the toolkit';
const GONE = { deletedAt: FOLDER_STAMP };
const NO_FORK = { fork: null, upstreamFork: null };
const UNSORTED = { items: [], moreCount: 0, hasNote: false };
const IN = { inLibrary: true, ...NO_FORK, summary: UNSORTED };
const OUT = { inLibrary: false, ...NO_FORK, summary: null };

/** Tags `names` on repository `repoId`, through the stores; `removed` ones are taken off again. */
async function tag(
  db: RepoOrganizerDb,
  repoId: number,
  names: readonly string[],
  removed: readonly string[] = [],
): Promise<void> {
  const deps = testStoreDeps(db, `t${String(repoId)}`);
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  await [...names, ...removed].reduce(async (before, name) => {
    await before;
    const made = await tags.ensure(name);
    const id = made.success ? made.data.id : '';
    await repoTags.add(repoId, id);
    if (removed.includes(name)) {
      await repoTags.remove(repoId, id);
    }
  }, Promise.resolve());
}

/**
 * Repository 10 (`example-org/toolkit`, starred) in two live folders, in a deleted one and out of
 * another (a deleted membership), with three live tags, a removed tag and a note.
 */
async function seedOrganized(db: RepoOrganizerDb): Promise<void> {
  await seedRepos(db);
  await db.folders.bulkPut([
    folderFixture('folder-r', { name: 'Research' }),
    folderFixture('folder-a', { name: 'Agents' }),
    folderFixture('folder-d', { name: 'Deleted', ...GONE }),
    folderFixture('folder-o', { name: 'Left' }),
  ]);
  await db.folderItems.bulkPut([
    folderItemFixture('folder-r', 10),
    folderItemFixture('folder-a', 10),
    folderItemFixture('folder-d', 10),
    folderItemFixture('folder-o', 10, GONE),
  ]);
  await tag(db, 10, ['self-hosted', 'agents', 'zeta'], ['dropped']);
  await createNoteStore(db, testStoreDeps(db, 'n')).save(10, PRIVATE_NOTE);
}

async function seedFork(db: RepoOrganizerDb, status: ForkStatus = BEHIND): Promise<void> {
  await seedRepos(db);
  await db.repos.put(
    storedRepo(2, { isFork: true, sources: { starred: false, owned: true }, starredAt: null }),
  );
  await db.forkStatus.put(status);
}

describe('annotations/state', () => {
  it('says whether the repository of the page is in the library, and nothing else', async () => {
    const db = getDb();
    await seedRepos(db);
    await createSavedStore(db, testStoreDeps(db, 's')).save({
      repoId: 4,
      nodeId: null,
      fullName: 'example-org/kept',
    });

    expect(await state(db, 'example-org/toolkit')).toEqual({ success: true, data: IN });
    expect(await state(db, 'Example-Org/Kept')).toEqual({ success: true, data: IN });
    expect(await state(db, 'example-user/repo-3')).toEqual({ success: true, data: OUT });
    expect(await state(db, 'example-org/unknown')).toEqual({ success: true, data: OUT });
  });

  it('gives how an own fork stands, on its page and on its upstream page', async () => {
    const db = getDb();
    await seedFork(db);
    const behind = { state: 'behind', aheadBy: 0, behindBy: 3 };

    expect(await state(db, 'example-user/repo-2')).toEqual({
      success: true,
      data: { ...IN, fork: behind },
    });
    expect(await state(db, 'example-org/upstream')).toEqual({
      success: true,
      data: { ...OUT, upstreamFork: behind },
    });
  });

  it('gives no fork status that could not be compared, or of a fork no longer the viewer’s', async () => {
    const db = getDb();
    await seedFork(db, { ...BEHIND, state: null });
    expect(await state(db, 'example-user/repo-2')).toEqual({ success: true, data: IN });

    await db.forkStatus.put(BEHIND);
    await db.repos.put(storedRepo(2, { isFork: true, status: 'gone', goneAt: BEHIND.checkedAt }));
    expect(await state(db, 'example-org/upstream')).toEqual({ success: true, data: OUT });
  });

  it('serves only the repository of the sender’s page', async () => {
    const db = getDb();
    await seedFork(db);
    const otherPage = { success: false, error: 'errors.inject.otherPage' };

    expect(await state(db, 'example-user/repo-2', { page: '/example-org/toolkit' })).toEqual(
      otherPage,
    );
    expect(await state(db, 'example-user/repo-2', { page: '/example-user?tab=stars' })).toEqual(
      otherPage,
    );
  });
});

describe('the summary of annotations/state (D59, R5-M1)', () => {
  it('gives the first four live folders and tags, how many more, and that there is a note', async () => {
    const db = getDb();
    await seedOrganized(db);

    const answer = await state(db, 'example-org/toolkit');

    expect(answer).toEqual({
      success: true,
      data: {
        ...IN,
        summary: {
          items: [
            { kind: 'folder', id: 'folder-a', name: 'Agents' },
            { kind: 'folder', id: 'folder-r', name: 'Research' },
            { kind: 'tag', id: expect.any(String) as unknown, name: 'agents', color: null },
            { kind: 'tag', id: expect.any(String) as unknown, name: 'self-hosted', color: null },
          ],
          moreCount: 1,
          hasNote: true,
        },
      },
    });
    const text = JSON.stringify(answer);
    expect(text).not.toContain(PRIVATE_NOTE);
    expect(text).not.toContain('zeta');
    expect(text).not.toContain('dropped');
  });

  it('gives no summary of a repository outside the library', async () => {
    const db = getDb();
    await seedOrganized(db);
    await db.repos.put(storedRepo(10, { status: 'gone', goneAt: FOLDER_STAMP }));

    expect(await state(db, 'example-org/toolkit')).toEqual({ success: true, data: OUT });
  });

  it('says there is no note once the note was emptied', async () => {
    const db = getDb();
    await seedRepos(db);
    const notes = createNoteStore(db, testStoreDeps(db, 'n'));
    await notes.save(10, PRIVATE_NOTE);
    await notes.save(10, '');

    expect(await state(db, 'example-org/toolkit')).toEqual({ success: true, data: IN });
  });

  it('gives a tab the summaries of 5 repositories a minute, then membership only', async () => {
    const db = getDb();
    await db.repos.bulkPut(
      Array.from({ length: 6 }, (_, index) =>
        storedRepo(20 + index, { fullName: `example-org/repo-${String(index)}` }),
      ),
    );
    await tag(db, 25, ['sixth']);
    const on = router(db);
    const summaries = async (tabId: number, indexes: readonly number[]) => {
      const answers = await Promise.all(
        indexes.map((index) => state(db, `example-org/repo-${String(index)}`, { tabId, on })),
      );
      return answers.map((answer) => (answer as { data: { summary: unknown } }).data.summary);
    };

    expect(await summaries(1, [0, 1, 2, 3, 4])).toEqual(Array.from({ length: 5 }, () => UNSORTED));
    expect(await summaries(1, [5])).toEqual([null]);
    expect(await state(db, 'example-org/repo-5', { tabId: 1, on })).toEqual({
      success: true,
      data: { ...IN, summary: null },
    });
    expect(await summaries(1, [0])).toEqual([UNSORTED]);
    const [sixth] = await summaries(2, [5]);
    expect(sixth).toEqual({
      items: [{ kind: 'tag', id: expect.any(String) as unknown, name: 'sixth', color: null }],
      moreCount: 0,
      hasNote: false,
    });
  });
});
