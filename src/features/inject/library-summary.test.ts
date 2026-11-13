// D60 (2026-11-13, the user's choice B+D): what the note row and the note card of a repository
// page draw comes with annotations/state, in the bucket of names (R5-M1): the first 500
// characters of the live note without the white space around it, whether it goes on, the first
// three live links in display order by id, host and title, and how many links there are. Never
// a link's URL, path or query (security review M1); a title that is itself an address leaves as
// the host (M2), and a host longer than a DNS name as '' (L1), link by link.
import { describe, expect, it } from 'vitest';
import { createLinkStore } from '@/features/links/link-store';
import { createNoteStore } from '@/features/notes/note-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { seedRepos } from '../../../tests/support/inject';
import { IN, UNSORTED, askState, stateRouter } from '../../../tests/support/library-state';
import { testStoreDeps } from '../../../tests/support/user-data';

const getDb = setupTestDb();

const PRIVATE_NOTE = 'A private note on the toolkit';
/** Saves `body` as the note of repository `repoId`, through the store. */
async function note(db: RepoOrganizerDb, repoId: number, body: string): Promise<void> {
  await createNoteStore(db, testStoreDeps(db, `n${String(repoId)}`)).save(repoId, body);
}

/** The summary of the library state of `fullName`, asked from a fresh tab. */
async function summaryOf(db: RepoOrganizerDb, fullName: string, tabId = 1): Promise<unknown> {
  const answer = (await askState(db, fullName, { tabId })) as { data: { summary: unknown } };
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
    const on = stateRouter(db);
    await Promise.all(
      [0, 1, 2, 3, 4].map((index) => askState(db, `example-org/repo-${String(index)}`, { on })),
    );

    const answer = await askState(db, 'example-org/repo-5', { on });

    expect(answer).toEqual({ success: true, data: { ...IN, summary: null } });
    const text = JSON.stringify(answer);
    for (const part of [PRIVATE_NOTE, 'docs.example.test', 'Docs', 'private/path']) {
      expect(text).not.toContain(part);
    }
  });
});

// Security review M2 (D60): a title can be the link's own address with its path and query (Chrome
// names a page without a title by its address, and a capture keeps the tab's title), so a title
// that is an address leaves as the host. Code review L2, security review L1: a hostname longer
// than a DNS name leaves as '', link by link, and the state still answers.
describe('the titles and hosts that leave with annotations/state (D60)', () => {
  it('sends the host for a title that is an address, also for a link stored before', async () => {
    const db = getDb();
    await seedRepos(db);
    const links = createLinkStore(db, testStoreDeps(db, 'l'));
    const raw = 'raw.example.test/o/r/main/notes.md?token=SECRET-TOKEN';
    await links.add({ repoId: 10 }, { url: `https://${raw}`, title: raw });
    await links.add(
      { repoId: 10 },
      {
        url: 'https://drive.example.test/file/d/PRIVATE-ID/view',
        title: 'https://drive.example.test/file/d/PRIVATE-ID/view',
      },
    );
    await links.add({ repoId: 10 }, { url: 'https://docs.example.test/guide', title: 'Docs' });

    const summary = (await summaryOf(db, 'example-org/toolkit')) as { links: unknown };

    expect(summary.links).toEqual([
      { id: expect.any(String) as unknown, host: 'raw.example.test', title: 'raw.example.test' },
      {
        id: expect.any(String) as unknown,
        host: 'drive.example.test',
        title: 'drive.example.test',
      },
      { id: expect.any(String) as unknown, host: 'docs.example.test', title: 'Docs' },
    ]);
    const text = JSON.stringify(summary);
    for (const part of ['SECRET-TOKEN', 'PRIVATE-ID', 'notes.md', '/o/r/main', 'token=']) {
      expect(text).not.toContain(part);
    }
  });

  it('sends no host longer than a DNS name, and still answers the state', async () => {
    const db = getDb();
    await seedRepos(db);
    const long = `${'a'.repeat(300)}.example.test`;
    await createLinkStore(db, testStoreDeps(db, 'l')).add(
      { repoId: 10 },
      { url: `https://${long}/doc`, title: 'Long host' },
    );

    const answer = await askState(db, 'example-org/toolkit');

    expect(answer).toEqual({
      success: true,
      data: {
        ...IN,
        summary: {
          ...UNSORTED,
          links: [{ id: expect.any(String) as unknown, host: '', title: 'Long host' }],
          linkCount: 1,
        },
      },
    });
  });
});
