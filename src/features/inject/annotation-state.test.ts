// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): the closed
// panel of a repository page shows at once whether the repository is in the library, and how a
// fork of the viewer stands: on the fork's page, and on its upstream's page ("You have a fork").
// D59 (try-out 2026-11-12, the user's choice): for a repository in the library also its live
// folders and tags, and whether it has a note, never the note itself; the links still wait for
// "Show details". It serves only the repository of the sender's page.
import { describe, expect, it, vi } from 'vitest';
import { createNoteStore } from '@/features/notes/note-store';
import { createSavedStore } from '@/features/saved/saved-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { FOLDER_STAMP, folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { appRouter, ask, githubSender, seedRepos } from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createAnnotationHandlers } from './annotation-handlers';

const getDb = setupTestDb();

function router(db: RepoOrganizerDb) {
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

function state(db: RepoOrganizerDb, fullName: string, page: string = `/${fullName}`) {
  return ask(router(db), githubSender(page), 'annotations/state', { fullName });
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

/**
 * Repository 10 (`example-org/toolkit`, starred) in two live folders, in a deleted one and out of
 * another (a deleted membership), with a live tag, a removed tag and a note.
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
  const deps = testStoreDeps(db, 't');
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  const kept = await tags.create('self-hosted');
  const removed = await tags.create('dropped');
  await repoTags.add(10, kept.success ? kept.data.id : '');
  await repoTags.add(10, removed.success ? removed.data.id : '');
  await repoTags.remove(10, removed.success ? removed.data.id : '');
  await createNoteStore(db, deps).save(10, PRIVATE_NOTE);
}

async function seedFork(db: RepoOrganizerDb, status: ForkStatus = BEHIND): Promise<void> {
  await seedRepos(db);
  await db.repos.put(
    storedRepo(2, { isFork: true, sources: { starred: false, owned: true }, starredAt: null }),
  );
  await db.forkStatus.put(status);
}

const UNSORTED = { folders: [], tags: [], hasNote: false };
const NOT_A_FORK = { fork: null, upstreamFork: null, ...UNSORTED };

describe('annotations/state', () => {
  it('says whether the repository of the page is in the library, and nothing else', async () => {
    const db = getDb();
    await seedRepos(db);
    await createSavedStore(db, testStoreDeps(db, 's')).save({
      repoId: 4,
      nodeId: null,
      fullName: 'example-org/kept',
    });

    expect(await state(db, 'example-org/toolkit')).toEqual({
      success: true,
      data: { inLibrary: true, ...NOT_A_FORK },
    });
    expect(await state(db, 'Example-Org/Kept')).toEqual({
      success: true,
      data: { inLibrary: true, ...NOT_A_FORK },
    });
    expect(await state(db, 'example-user/repo-3')).toEqual({
      success: true,
      data: { inLibrary: false, ...NOT_A_FORK },
    });
    expect(await state(db, 'example-org/unknown')).toEqual({
      success: true,
      data: { inLibrary: false, ...NOT_A_FORK },
    });
  });

  it('gives how an own fork stands, on its page and on its upstream page', async () => {
    const db = getDb();
    await seedFork(db);
    const behind = { state: 'behind', aheadBy: 0, behindBy: 3 };

    expect(await state(db, 'example-user/repo-2')).toEqual({
      success: true,
      data: { inLibrary: true, fork: behind, upstreamFork: null, ...UNSORTED },
    });
    expect(await state(db, 'example-org/upstream')).toEqual({
      success: true,
      data: { inLibrary: false, fork: null, upstreamFork: behind, ...UNSORTED },
    });
  });

  it('gives no fork status that could not be compared, or of a fork no longer the viewer’s', async () => {
    const db = getDb();
    await seedFork(db, { ...BEHIND, state: null });
    expect(await state(db, 'example-user/repo-2')).toEqual({
      success: true,
      data: { inLibrary: true, ...NOT_A_FORK },
    });

    await db.forkStatus.put(BEHIND);
    await db.repos.put(storedRepo(2, { isFork: true, status: 'gone', goneAt: BEHIND.checkedAt }));
    expect(await state(db, 'example-org/upstream')).toEqual({
      success: true,
      data: { inLibrary: false, ...NOT_A_FORK },
    });
  });

  it('gives the live folders and tags of a repository in the library and that it has a note', async () => {
    const db = getDb();
    await seedOrganized(db);

    const answer = await state(db, 'example-org/toolkit');

    expect(answer).toEqual({
      success: true,
      data: {
        inLibrary: true,
        ...NOT_A_FORK,
        folders: [
          { id: 'folder-a', name: 'Agents' },
          { id: 'folder-r', name: 'Research' },
        ],
        tags: [{ id: 't-1', name: 'self-hosted', color: null }],
        hasNote: true,
      },
    });
    expect(JSON.stringify(answer)).not.toContain(PRIVATE_NOTE);
  });

  it('gives no folder, tag or note of a repository outside the library', async () => {
    const db = getDb();
    await seedOrganized(db);
    await db.repos.put(storedRepo(10, { status: 'gone', goneAt: FOLDER_STAMP }));

    expect(await state(db, 'example-org/toolkit')).toEqual({
      success: true,
      data: { inLibrary: false, ...NOT_A_FORK },
    });
  });

  it('says there is no note once the note was emptied', async () => {
    const db = getDb();
    await seedRepos(db);
    const notes = createNoteStore(db, testStoreDeps(db, 'n'));
    await notes.save(10, PRIVATE_NOTE);
    await notes.save(10, '');

    expect(await state(db, 'example-org/toolkit')).toEqual({
      success: true,
      data: { inLibrary: true, ...NOT_A_FORK },
    });
  });

  it('serves only the repository of the sender’s page', async () => {
    const db = getDb();
    await seedFork(db);

    expect(await state(db, 'example-user/repo-2', '/example-org/toolkit')).toEqual({
      success: false,
      error: 'errors.inject.otherPage',
    });
    expect(await state(db, 'example-user/repo-2', '/example-user?tab=stars')).toEqual({
      success: false,
      error: 'errors.inject.otherPage',
    });
  });
});
