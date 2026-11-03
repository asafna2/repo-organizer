// T7.06, T7.15: the background answers the content script's annotation, tag, folder and
// dashboard messages from the database, only for a sender on github.com, and per-repo requests
// only for the repository of the sender's page. Badges get link counts, never URLs or titles.
import { describe, expect, it, vi } from 'vitest';
import { createLinkStore } from '@/features/links/link-store';
import { createNoteStore } from '@/features/notes/note-store';
import { createSavedStore } from '@/features/saved/saved-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { folderFixture } from '../../../tests/fixtures/folders';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import {
  DASHBOARD_SENDER,
  FOREIGN_SENDER,
  appRouter,
  ask,
  githubSender,
  seedRepos,
} from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createAnnotationHandlers } from './annotation-handlers';

const getDb = setupTestDb();
const STARS = githubSender('/example-user?tab=stars');
const TOOLKIT_PAGE = githubSender('/example-org/toolkit');

async function seedLibrary(db: RepoOrganizerDb) {
  const deps = testStoreDeps(db, 'lib');
  await seedRepos(db);
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  const cli = await tags.create('cli');
  const old = await tags.create('old');
  const cliId = cli.success ? cli.data.id : '';
  const oldId = old.success ? old.data.id : '';
  await repoTags.add(1, cliId);
  await repoTags.add(1, oldId);
  await repoTags.remove(1, oldId);
  await repoTags.add(10, cliId);
  await createNoteStore(db, deps).save(1, `${'n'.repeat(150)} end`);
  const links = createLinkStore(db, deps);
  await links.add({ repoId: 1 }, { url: 'https://drive.example.test/doc', title: 'Secret plan' });
  await links.add({ repoId: 1 }, { url: 'https://chat.example.test/c/1' });
  const gone = await links.add({ repoId: 1 }, { url: 'https://old.example.test/' });
  await links.remove(gone.success ? gone.data.id : '');
  await createSavedStore(db, deps).save({ repoId: 4, nodeId: null, fullName: 'example-org/kept' });
  await db.followUps.put(followUpFixture(10, { nextFireAt: '2026-11-06T07:00:00.000Z' }));
  await db.followUps.put(followUpFixture(2, { status: 'done', nextFireAt: null }));
  return { deps, cliId };
}

function router(db: RepoOrganizerDb, openDashboard = vi.fn(() => Promise.resolve())) {
  const { meta, newId } = testStoreDeps(db, 'h');
  return appRouter(
    createAnnotationHandlers({
      db,
      storeDeps: { meta, newId },
      openDashboard,
      viewerLogin: () => Promise.resolve('example-user'),
    }),
  );
}

describe('annotations/byFullNames', () => {
  it('answers the repositories of the library among the names, matched without case', async () => {
    const db = getDb();
    const { cliId } = await seedLibrary(db);

    const answer = await ask(router(db), STARS, 'annotations/byFullNames', {
      fullNames: [
        'Example-User/Repo-1',
        'example-user/repo-2',
        'example-user/repo-3',
        'example-org/kept',
        'example-org/toolkit',
        'example-org/unknown',
      ],
    });

    expect(answer).toEqual({
      success: true,
      data: {
        items: [
          {
            fullName: 'Example-User/Repo-1',
            repoId: 1,
            sources: { starred: true, owned: false, saved: false },
            starredAt: '2026-10-30T12:00:00Z',
            tags: [{ id: cliId, name: 'cli', color: null }],
            notePreview: 'n'.repeat(140),
            dueAt: null,
            linkCount: 2,
          },
          expect.objectContaining({
            fullName: 'example-user/repo-2',
            sources: { starred: false, owned: true, saved: false },
            dueAt: null,
            linkCount: 0,
          }),
          expect.objectContaining({
            fullName: 'example-org/kept',
            repoId: 4,
            sources: { starred: false, owned: false, saved: true },
            starredAt: null,
            tags: [],
            notePreview: null,
          }),
          expect.objectContaining({
            fullName: 'example-org/toolkit',
            repoId: 10,
            dueAt: '2026-11-06T07:00:00.000Z',
          }),
        ],
      },
    });
  });

  it('never carries a link URL or title (T7.15)', async () => {
    const db = getDb();
    await seedLibrary(db);

    const answer = await ask(router(db), STARS, 'annotations/byFullNames', {
      fullNames: ['example-user/repo-1'],
    });

    const text = JSON.stringify(answer);
    expect(text).not.toContain('drive.example.test');
    expect(text).not.toContain('Secret plan');
    expect(text).not.toContain('chat.example.test');
  });

  // Security review M1, defense in depth: badges belong to the viewer's own stars and
  // repositories tabs; a repository page may ask about its own name only.
  it('answers the viewer repositories tab and a repository page about itself', async () => {
    const db = getDb();
    await seedLibrary(db);

    expect(
      await ask(
        router(db),
        githubSender('/example-user?tab=repositories'),
        'annotations/byFullNames',
        {
          fullNames: ['example-user/repo-2'],
        },
      ),
    ).toMatchObject({ success: true, data: { items: [{ repoId: 2 }] } });
    expect(
      await ask(router(db), TOOLKIT_PAGE, 'annotations/byFullNames', {
        fullNames: ['Example-Org/Toolkit'],
      }),
    ).toMatchObject({ success: true, data: { items: [{ repoId: 10 }] } });
  });

  it.each([
    ['an owner page', githubSender('/example-org'), ['example-org/toolkit']],
    ['the stars tab of another user', githubSender('/someone-else?tab=stars'), ['x/y']],
    ['a repository page asking about another', TOOLKIT_PAGE, ['example-user/repo-1']],
    [
      'a repository page asking about itself and another',
      TOOLKIT_PAGE,
      ['example-org/toolkit', 'example-user/repo-1'],
    ],
    ['a page without a surface', githubSender('/settings/profile'), ['example-user/repo-1']],
  ])('refuses %s', async (_label, sender, fullNames) => {
    const db = getDb();
    await seedLibrary(db);

    expect(await ask(router(db), sender, 'annotations/byFullNames', { fullNames })).toEqual({
      success: false,
      error: 'errors.inject.otherPage',
    });
  });

  it.each([
    ['a page that is not github.com', FOREIGN_SENDER],
    ['an extension page', DASHBOARD_SENDER],
  ])('refuses %s', async (_label, sender) => {
    const db = getDb();
    await seedLibrary(db);

    expect(
      await ask(router(db), sender, 'annotations/byFullNames', {
        fullNames: ['example-user/repo-1'],
      }),
    ).toEqual({ success: false, error: 'errors.messaging.forbidden' });
  });

  it('refuses more than 200 names and a name that is not owner/name', async () => {
    const db = getDb();
    const names = Array.from({ length: 201 }, (_, index) => `example-user/repo-${String(index)}`);

    expect(await ask(router(db), STARS, 'annotations/byFullNames', { fullNames: names })).toEqual({
      success: false,
      error: 'errors.messaging.invalid',
    });
    expect(
      await ask(router(db), STARS, 'annotations/byFullNames', { fullNames: ['no-slash'] }),
    ).toEqual({ success: false, error: 'errors.messaging.invalid' });
  });
});

describe('annotations/get and annotations/update', () => {
  it('gives the whole note and the summary of the repository of the page', async () => {
    const db = getDb();
    await createNoteStore(db, testStoreDeps(db)).save(10, 'A long note about the toolkit');
    await seedRepos(db);

    expect(
      await ask(router(db), TOOLKIT_PAGE, 'annotations/get', { fullName: 'example-org/toolkit' }),
    ).toMatchObject({
      success: true,
      data: {
        annotation: {
          repoId: 10,
          note: 'A long note about the toolkit',
          notePreview: 'A long note about the toolkit',
        },
      },
    });
  });

  it('gives null for a repository page outside the library', async () => {
    const db = getDb();
    await seedRepos(db);

    expect(
      await ask(router(db), githubSender('/example-org/other'), 'annotations/get', {
        fullName: 'example-org/other',
      }),
    ).toEqual({ success: true, data: { annotation: null } });
  });

  it.each([
    ['another repository than the page', TOOLKIT_PAGE, 'example-user/repo-1'],
    ['a list page', STARS, 'example-user/repo-1'],
  ])('refuses a request for %s', async (_label, sender, fullName) => {
    const db = getDb();
    await seedLibrary(db);

    expect(await ask(router(db), sender, 'annotations/get', { fullName })).toEqual({
      success: false,
      error: 'errors.inject.otherPage',
    });
    expect(await ask(router(db), sender, 'annotations/update', { fullName, note: 'x' })).toEqual({
      success: false,
      error: 'errors.inject.otherPage',
    });
  });

  it('saves the note and the tags of the repository of the page', async () => {
    const db = getDb();
    const { cliId } = await seedLibrary(db);
    const page = githubSender('/example-user/repo-2');

    const answer = await ask(router(db), page, 'annotations/update', {
      fullName: 'Example-User/Repo-2',
      note: 'Now with a note',
      tagIds: [cliId],
    });

    expect(answer).toMatchObject({
      success: true,
      data: { annotation: { repoId: 2, note: 'Now with a note', tags: [{ id: cliId }] } },
    });
    expect((await db.notes.get(2))?.body).toBe('Now with a note');
  });

  // Security review M3: an edit on a github.com page keeps the note from before it for the dashboard.
  it('keeps the note from before an edit on the page, in IndexedDB', async () => {
    const db = getDb();
    await seedLibrary(db);
    const page = githubSender('/example-user/repo-1');

    await ask(router(db), page, 'annotations/update', {
      fullName: 'example-user/repo-1',
      note: 'x',
    });

    expect(await db.noteVersions.get(1)).toMatchObject({ body: `${'n'.repeat(150)} end` });
  });

  it('refuses an unknown tag and a repository outside the library, and writes nothing', async () => {
    const db = getDb();
    await seedLibrary(db);

    expect(
      await ask(router(db), githubSender('/example-user/repo-2'), 'annotations/update', {
        fullName: 'example-user/repo-2',
        tagIds: ['no-such-tag'],
      }),
    ).toEqual({ success: false, error: 'errors.tags.notFound' });
    expect(
      await ask(router(db), githubSender('/example-org/other'), 'annotations/update', {
        fullName: 'example-org/other',
        note: 'x',
      }),
    ).toEqual({ success: false, error: 'errors.inject.notInLibrary' });
    expect(await db.notes.get(2)).toBeUndefined();
  });

  // Security review M3: deleting a note from github.com is refused; the panel opens the dashboard.
  it.each(['', '   \n '])('refuses to clear the note from a github.com page (%j)', async (note) => {
    const db = getDb();
    await seedLibrary(db);
    const page = githubSender('/example-user/repo-1');

    expect(
      await ask(router(db), page, 'annotations/update', { fullName: 'example-user/repo-1', note }),
    ).toEqual({ success: false, error: 'errors.inject.useDashboard' });
    expect((await db.notes.get(1))?.body).toBe(`${'n'.repeat(150)} end`);
  });

  it('refuses an update that changes nothing', async () => {
    const db = getDb();

    expect(
      await ask(router(db), TOOLKIT_PAGE, 'annotations/update', {
        fullName: 'example-org/toolkit',
      }),
    ).toEqual({ success: false, error: 'errors.messaging.invalid' });
  });
});

describe('tags/search, tags/create and folders/list', () => {
  it('finds live tags by name, those that start with the query first', async () => {
    const db = getDb();
    const tags = createTagStore(db, testStoreDeps(db, 't'));
    await tags.create('Rust tools');
    await tags.create('trust');
    await tags.create('python');
    const removed = await tags.create('rusty');
    await tags.remove(removed.success ? removed.data.id : '');

    const answer = await ask(router(db), STARS, 'tags/search', { query: ' RUST ' });

    expect(answer).toMatchObject({
      success: true,
      data: { tags: [{ name: 'Rust tools' }, { name: 'trust' }] },
    });
  });

  it('limits the search and gives every tag for an empty query', async () => {
    const db = getDb();
    const tags = createTagStore(db, testStoreDeps(db, 't'));
    await tags.create('a1');
    await tags.create('a2');
    await tags.create('a3');

    expect(await ask(router(db), STARS, 'tags/search', { query: '', limit: 2 })).toMatchObject({
      success: true,
      data: { tags: [{ name: 'a1' }, { name: 'a2' }] },
    });
  });

  it('creates a tag, or gives the one of that name', async () => {
    const db = getDb();

    const first = await ask(router(db), STARS, 'tags/create', { name: '  Web ' });
    const again = await ask(router(db), STARS, 'tags/create', { name: 'web' });

    expect(first).toMatchObject({ success: true, data: { tag: { name: 'Web', color: null } } });
    expect(again).toEqual(first);
  });

  it('lists the live folders for a picker, without their memberships', async () => {
    const db = getDb();
    await db.folders.bulkPut([
      folderFixture('f-top', { name: 'Top', position: 2 }),
      folderFixture('f-child', { name: 'Child', parentId: 'f-top', position: 1 }),
      folderFixture('f-gone', { deletedAt: '2026-11-02T00:00:00.000Z' }),
    ]);

    expect(await ask(router(db), STARS, 'folders/list', {})).toEqual({
      success: true,
      data: {
        folders: [
          { id: 'f-child', parentId: 'f-top', name: 'Child', position: 1 },
          { id: 'f-top', parentId: null, name: 'Top', position: 2 },
        ],
      },
    });
  });
});

describe('dashboard/open', () => {
  it('opens the dashboard at an allowed route', async () => {
    const db = getDb();
    const open = vi.fn(() => Promise.resolve());

    expect(
      await ask(router(db, open), DASHBOARD_SENDER, 'dashboard/open', { route: '#/repos' }),
    ).toEqual({ success: true, data: { opened: true } });
    expect(await ask(router(db, open), STARS, 'dashboard/open', {})).toMatchObject({
      success: true,
    });
    expect(open.mock.calls).toEqual([['#/repos'], [undefined]]);
  });

  // Security review L4: a github.com page may open only the routes its UI needs.
  it.each([
    '#/',
    '#/due',
    '#/settings',
    '#/owner-import/example-org',
    '#/owner-import/Example-Org-2',
    '#/repo/example-org/toolkit',
    '#/repo/example-org/next.js',
  ])('opens the route %s for a github.com page', async (route) => {
    const open = vi.fn(() => Promise.resolve());

    expect(await ask(router(getDb(), open), STARS, 'dashboard/open', { route })).toEqual({
      success: true,
      data: { opened: true },
    });
    expect(open).toHaveBeenCalledWith(route);
  });

  it.each([
    '#/repos',
    '#/capture',
    '#/settings/token',
    '#/owner-import/',
    '#/owner-import/-bad-',
    '#/owner-import/example-org/x',
    '#/repo/example-org',
    '#/repo/example-org/..',
    '#/repo/settings/toolkit',
    'https://example.test',
    '#/x y',
  ])('refuses the route %s for a github.com page', async (route) => {
    const open = vi.fn(() => Promise.resolve());

    expect(await ask(router(getDb(), open), STARS, 'dashboard/open', { route })).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['https://example.test', '#/../x?y', 'javascript:alert(1)', '#/x y'])(
    'refuses the route %s for an extension page',
    async (route) => {
      const open = vi.fn(() => Promise.resolve());

      expect(
        await ask(router(getDb(), open), DASHBOARD_SENDER, 'dashboard/open', { route }),
      ).toEqual({ success: false, error: 'errors.messaging.invalid' });
      expect(open).not.toHaveBeenCalled();
    },
  );
});
