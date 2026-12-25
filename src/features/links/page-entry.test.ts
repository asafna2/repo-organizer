import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { statusOf } from '../../../tests/support/forks';
import { createRepoStore } from '@/features/corpus/repo-store';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Link, Repo, RepoTag, SavedRepo, Tag } from '@/shared/db/types';
import { libraryReposOf } from './capture-targets';
import { loadPageEntry } from './page-entry';

// Perf (2026-11-12, the user's report of a slow popup): on a repository page the popup reads that
// repository alone, by name, with its own user data and the folder tree, instead of the whole
// library and every view: the same view, and the same answer to "is it in the library", as the
// library's (capture-targets.ts libraryReposOf), whatever the size of the library.

const testDb = setupTestDb();

const META = { updatedAt: '2026-11-12T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const DELETED = { deletedAt: '2026-11-12T11:00:00.000Z', updatedAt: '2026-11-12T11:00:00.000Z' };
const NO_SOURCE = { sources: { starred: false, owned: false }, starredAt: null };

function tagOf(id: string, name: string, extra: Partial<Tag> = {}): Tag {
  return { id, name, normalized: name.toLowerCase(), color: null, ...META, ...extra };
}

function taggingOf(repoId: number, tagId: string): RepoTag {
  return { repoId, tagId, origin: 'manual', ...META };
}

function savedOf(repoId: number, fullName: string): SavedRepo {
  const savedAt = META.updatedAt;
  return { repoId, nodeId: null, fullName, savedAt, importBatchId: null, ...META };
}

function linkOf(id: string, repoId: number): Link {
  const at = { position: 1024, createdAt: META.updatedAt, ...META };
  return { id, repoId, folderId: null, url: 'https://example.com/', title: 'Home', ...at };
}

/** atlas (1) organized; beacon (2) gone; compass (3) with no source; delta (4) saved only. */
async function seed(db: RepoOrganizerDb): Promise<void> {
  await createRepoStore(db).putMany([
    storedRepo(1, { fullName: 'example-org/atlas' }),
    storedRepo(2, { fullName: 'example-org/beacon', status: 'gone', goneAt: META.updatedAt }),
    storedRepo(3, { fullName: 'example-org/compass', ...NO_SOURCE }),
    storedRepo(4, { fullName: 'example-org/delta', ...NO_SOURCE }),
  ]);
  await db.folders.bulkPut([
    folderFixture('f-1', { name: 'Research' }),
    folderFixture('f-old', { name: 'Old', ...DELETED }),
  ]);
  await db.folderItems.bulkPut([folderItemFixture('f-1', 1), folderItemFixture('f-old', 1)]);
  await db.tags.bulkPut([tagOf('t-1', 'agents'), tagOf('t-2', 'gone', DELETED)]);
  await db.repoTags.bulkPut([taggingOf(1, 't-1'), taggingOf(1, 't-2'), taggingOf(3, 't-1')]);
  await db.notes.bulkPut([{ repoId: 1, body: 'A note.', ...META }]);
  await db.links.bulkPut([linkOf('l-1', 1), linkOf('l-2', 3)]);
  await db.savedRepos.bulkPut([savedOf(4, 'example-org/delta')]);
}

/**
 * The views the whole library gives, as the popup built them before, without the GitHub Lists and
 * the fork statuses, which the page entry does not read (code review P-L2: the popup shows neither).
 */
async function libraryOf(db: RepoOrganizerDb) {
  const data = indexUserData({
    tags: await db.tags.toArray(),
    repoTags: await db.repoTags.toArray(),
    notes: await db.notes.toArray(),
    links: await db.links.toArray(),
    savedRepos: await db.savedRepos.toArray(),
    folders: await db.folders.toArray(),
    folderItems: await db.folderItems.toArray(),
    followUps: await db.followUps.toArray(),
  });
  return libraryReposOf(buildRepoViews(await db.repos.toArray(), data));
}

describe('loadPageEntry', () => {
  it('gives the view of a library repository by its name in any case, as the library has it', async () => {
    const db = testDb();
    await seed(db);

    const page = await loadPageEntry(db, 'Example-Org/ATLAS');

    expect(page.entry?.id).toBe(1);
    expect(page.entry?.tags.map((tag) => tag.name)).toEqual(['agents']);
    expect(page.entry?.note).toBe('A note.');
    expect(page.entry?.folderIds).toEqual(['f-1']);
    expect(page.entry?.linkCount).toBe(1);
    expect(page.entry).toEqual((await libraryOf(db)).find((view) => view.id === 1));
    expect([...page.tree.byId.keys()]).toEqual(['f-1']);
  });

  it('counts a repository saved in the extension without a star', async () => {
    const db = testDb();
    await seed(db);

    const page = await loadPageEntry(db, 'example-org/delta');

    expect(page.entry?.id).toBe(4);
    expect(page.entry?.sources.saved).toBe(true);
    expect(page.entry).toEqual((await libraryOf(db)).find((view) => view.id === 4));
  });

  it.each([
    ['a repository that is gone', 'example-org/beacon'],
    ['one with no star, no ownership and no save', 'example-org/compass'],
    ['one the database does not have', 'example-org/unknown'],
  ])('gives no entry for %s, and the folder tree still', async (_label, fullName) => {
    const db = testDb();
    await seed(db);

    const page = await loadPageEntry(db, fullName);

    expect(page.entry).toBeNull();
    expect([...page.tree.byId.keys()]).toEqual(['f-1']);
  });

  it('takes the first row of that name the library has, by id', async () => {
    const db = testDb();
    await createRepoStore(db).putMany([
      storedRepo(7, { fullName: 'example-org/moved', status: 'gone', goneAt: META.updatedAt }),
      storedRepo(9, { fullName: 'Example-Org/Moved' }),
      storedRepo(12, { fullName: 'example-org/moved' }),
    ]);

    expect((await loadPageEntry(db, 'example-org/moved')).entry?.id).toBe(9);
  });
});

// Code review LOW-2 (D63): on an own fork's page the popup lists the original's tags after the
// fork's own, as the library does, with the setting on, and only from an original the library has.
describe('the page of an own fork (D63)', () => {
  const FORK = 'example-user/tool';
  const ORIGINAL = 'example-org/tool';

  async function seedFork(db: RepoOrganizerDb, original: Partial<Repo> = {}): Promise<void> {
    await db.repos.bulkPut([
      storedRepo(30, { fullName: ORIGINAL, ...original }),
      storedRepo(31, {
        fullName: FORK,
        isFork: true,
        sources: { starred: false, owned: true },
        starredAt: null,
      }),
    ]);
    await db.forkStatus.put(
      statusOf(31, { fullName: FORK, parentFullName: ORIGINAL, parentKey: ORIGINAL }),
    );
    await db.tags.bulkPut([tagOf('t-react', 'React'), tagOf('t-ui', 'UI')]);
    await db.repoTags.bulkPut([
      taggingOf(30, 't-react'),
      taggingOf(30, 't-ui'),
      taggingOf(31, 't-react'),
    ]);
  }

  const shown = async (db: RepoOrganizerDb, forkTags?: boolean) => {
    const { entry } = await loadPageEntry(db, FORK, forkTags === undefined ? {} : { forkTags });
    return [entry?.tags.map((tag) => tag.name), entry?.inheritedTags.map((tag) => tag.name)];
  };

  it('gives the original tags the fork lacks after its own, with the setting on', async () => {
    const db = testDb();
    await seedFork(db);

    expect(await shown(db, true)).toEqual([['React'], ['UI']]);
    expect(await shown(db, false)).toEqual([['React'], []]);
    expect(await shown(db)).toEqual([['React'], []]);
  });

  it('takes the original only while the library has it', async () => {
    const db = testDb();
    await seedFork(db, NO_SOURCE);

    expect(await shown(db, true)).toEqual([['React'], []]);
    await db.savedRepos.put(savedOf(30, ORIGINAL));
    expect(await shown(db, true)).toEqual([['React'], ['UI']]);
  });
});
