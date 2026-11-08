// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): the closed
// panel of a repository page shows at once whether the repository is in the library, and how a
// fork of the viewer stands: on the fork's page, and on its upstream's page ("You have a fork").
// The answer carries nothing more: no note, link or tag, which still wait for "Show details". It
// serves only the repository of the sender's page.
import { describe, expect, it, vi } from 'vitest';
import { createSavedStore } from '@/features/saved/saved-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import { storedRepo } from '../../../tests/fixtures/corpus';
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

async function seedFork(db: RepoOrganizerDb, status: ForkStatus = BEHIND): Promise<void> {
  await seedRepos(db);
  await db.repos.put(
    storedRepo(2, { isFork: true, sources: { starred: false, owned: true }, starredAt: null }),
  );
  await db.forkStatus.put(status);
}

const NOT_A_FORK = { fork: null, upstreamFork: null };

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
      data: { inLibrary: true, fork: behind, upstreamFork: null },
    });
    expect(await state(db, 'example-org/upstream')).toEqual({
      success: true,
      data: { inLibrary: false, fork: null, upstreamFork: behind },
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
