// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): the closed
// panel of a repository page shows at once whether the repository is in the library, and how a
// fork of the viewer stands: on the fork's page, and on its upstream's page ("You have a fork").
// D59 (try-out 2026-11-12, the user's choice): for a repository in the library also a summary of
// what the head draws: its first four live folders and tags and how many more (never their names,
// security review R5-M1). D60 (2026-11-13, the user's choice B+D): and what the note row and the
// note card draw: the first 500 characters of the live note, whether it goes on, the first three
// live links in display order by id, host and title (never the URL, its path or query, security
// review M1), and how many links there are. A tab gets that summary for at most 5 distinct
// repositories a minute, then membership only (R5-M1). It serves only the repository of the
// sender's page.
import { describe, expect, it, vi } from 'vitest';
import { createLinkStore } from '@/features/links/link-store';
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
const NOTHING_DRAWN = { noteStart: null, noteCut: false, links: [], linkCount: 0 };
const UNSORTED = { items: [], moreCount: 0, ...NOTHING_DRAWN };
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
  it('gives the first four live folders and tags, how many more, and the start of the note', async () => {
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
          ...NOTHING_DRAWN,
          noteStart: PRIVATE_NOTE,
        },
      },
    });
    const text = JSON.stringify(answer);
    // D60 (the user's choice B+D): the note row draws the note at once, so its start comes along.
    expect(text).toContain(PRIVATE_NOTE);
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
      ...NOTHING_DRAWN,
    });
  });
});

/** Saves `body` as the note of repository `repoId`, through the store. */
async function note(db: RepoOrganizerDb, repoId: number, body: string): Promise<void> {
  await createNoteStore(db, testStoreDeps(db, `n${String(repoId)}`)).save(repoId, body);
}

/** The summary of the library state of `fullName`, asked from a fresh tab. */
async function summaryOf(db: RepoOrganizerDb, fullName: string, tabId = 1): Promise<unknown> {
  const answer = (await state(db, fullName, { tabId })) as { data: { summary: unknown } };
  return answer.data.summary;
}

describe('the note start of annotations/state (D60)', () => {
  it('gives the first 500 characters of the note, its line breaks, and that it goes on', async () => {
    const db = getDb();
    await seedRepos(db);
    const body = `${'x'.repeat(497)}\nyz and the private rest of the note`;
    await note(db, 10, body);

    const summary = await summaryOf(db, 'example-org/toolkit');

    expect(summary).toEqual({
      ...UNSORTED,
      noteStart: `${'x'.repeat(497)}\nyz`,
      noteCut: true,
    });
    expect(JSON.stringify(summary)).not.toContain('private rest');
  });

  it('gives a short note whole, without the white space around it', async () => {
    const db = getDb();
    await seedRepos(db);
    await note(db, 10, '\n  First line of the note\n\nA second line  \n');

    expect(await summaryOf(db, 'example-org/toolkit')).toEqual({
      ...UNSORTED,
      noteStart: 'First line of the note\n\nA second line',
    });
  });

  it('leaves out a note of white space only, and a deleted note', async () => {
    const db = getDb();
    await seedRepos(db);
    await note(db, 10, PRIVATE_NOTE);
    const live = await db.notes.get(10);
    if (live === undefined) {
      throw new Error('The note store saved no note.');
    }
    // The store deletes a blank note; an import or a sync could still leave one.
    await db.notes.put({ ...live, body: ' \n\t \n' });
    expect(await summaryOf(db, 'example-org/toolkit')).toEqual(UNSORTED);

    await note(db, 10, PRIVATE_NOTE);
    await note(db, 10, '');
    const summary = await summaryOf(db, 'example-org/toolkit');
    expect(summary).toEqual(UNSORTED);
    expect(JSON.stringify(summary)).not.toContain(PRIVATE_NOTE);
  });
});

const PRIVATE_PARTS = ['private/path', 'SECRET-QUERY', 'PRIVATE-ID', 'PRIVATE-CHAT', 'frag'];

/**
 * Five links on repository 10 through the store: one removed, the fourth moved first. Their
 * paths, queries and fragments are the private parts that must never leave the background.
 */
async function seedLinks(db: RepoOrganizerDb): Promise<readonly string[]> {
  const links = createLinkStore(db, testStoreDeps(db, 'l'));
  const inputs = [
    { url: 'https://docs.example.test/private/path?share=SECRET-QUERY#frag', title: 'Docs' },
    { url: 'https://drive.example.test/file/d/PRIVATE-ID/view', title: 'Spec' },
    { url: 'https://chat.example.test/share/PRIVATE-CHAT', title: '' },
    { url: 'https://four.example.test/x', title: 'Fourth' },
    { url: 'https://removed.example.test/gone', title: 'Removed' },
  ];
  const ids = await inputs.reduce<Promise<readonly string[]>>(async (before, input) => {
    const added = await links.add({ repoId: 10 }, input);
    return [...(await before), added.success ? added.data.id : ''];
  }, Promise.resolve([]));
  await links.remove(ids[4] ?? '');
  await links.move(ids[3] ?? '', 0);
  return ids;
}

describe('the links of annotations/state (D60)', () => {
  it('gives the first three live links in display order by host and title, and how many', async () => {
    const db = getDb();
    await seedRepos(db);
    const ids = await seedLinks(db);

    const summary = await summaryOf(db, 'example-org/toolkit');

    expect(summary).toEqual({
      ...UNSORTED,
      links: [
        { id: ids[3], host: 'four.example.test', title: 'Fourth' },
        { id: ids[0], host: 'docs.example.test', title: 'Docs' },
        { id: ids[1], host: 'drive.example.test', title: 'Spec' },
      ],
      linkCount: 4,
    });
    const text = JSON.stringify(summary);
    for (const part of [...PRIVATE_PARTS, 'https:', 'chat.example.test', 'Removed']) {
      expect(text).not.toContain(part);
    }
  });

  it('leaves the note and the links out past the bucket of names', async () => {
    const db = getDb();
    await db.repos.bulkPut(
      Array.from({ length: 6 }, (_, index) =>
        storedRepo(20 + index, { fullName: `example-org/repo-${String(index)}` }),
      ),
    );
    await note(db, 25, PRIVATE_NOTE);
    await createLinkStore(db, testStoreDeps(db, 'l')).add(
      { repoId: 25 },
      { url: 'https://docs.example.test/private/path', title: 'Docs' },
    );
    const on = router(db);
    await Promise.all(
      [0, 1, 2, 3, 4].map((index) => state(db, `example-org/repo-${String(index)}`, { on })),
    );

    const answer = await state(db, 'example-org/repo-5', { on });

    expect(answer).toEqual({ success: true, data: { ...IN, summary: null } });
    const text = JSON.stringify(answer);
    for (const part of [PRIVATE_NOTE, 'docs.example.test', 'Docs', 'private/path']) {
      expect(text).not.toContain(part);
    }
  });
});
