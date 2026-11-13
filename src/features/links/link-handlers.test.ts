// T7.16, FR-17: the panel of a repository page reads and changes the links of that repository
// only. The background validates every URL with the one link schema, so a forbidden scheme is
// refused even when the UI is bypassed, and a foreign sender gets nothing. Security review M1: a
// link's URL never enters github.com's renderer: the panel gets the host and the title, and the
// background opens the link itself (links/open). M3: removing a link happens in the dashboard.
import { describe, expect, it, vi } from 'vitest';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  DASHBOARD_SENDER,
  FOREIGN_SENDER,
  appRouter,
  ask,
  githubSender,
  seedRepos,
} from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createLinkHandlers } from './link-handlers';
import { createLinkStore } from './link-store';

const getDb = setupTestDb();
const PAGE = githubSender('/example-org/toolkit');
const TOOLKIT = 'example-org/toolkit';

function router(db: RepoOrganizerDb, openTab = vi.fn(() => Promise.resolve())) {
  const { meta, newId } = testStoreDeps(db, 'link');
  return appRouter(createLinkHandlers({ db, storeDeps: { meta, newId }, openTab }));
}

async function seedLinks(db: RepoOrganizerDb) {
  await seedRepos(db);
  const links = createLinkStore(db, testStoreDeps(db, 'seed'));
  await links.add(
    { repoId: 10 },
    { url: 'https://drive.example.test/doc?id=s3cret', title: 'Plan' },
  );
  await links.add({ repoId: 1 }, { url: 'https://other.example.test/' });
}

describe('links/listByOwner', () => {
  it('lists the host and title of each link of the repository on the page, never its URL', async () => {
    const db = getDb();
    await seedLinks(db);

    const answer = await ask(router(db), PAGE, 'links/listByOwner', { fullName: TOOLKIT });

    expect(answer).toEqual({
      success: true,
      data: {
        links: [
          {
            id: 'seed-1',
            host: 'drive.example.test',
            title: 'Plan',
            position: expect.any(Number) as number,
          },
        ],
      },
    });
    expect(JSON.stringify(answer)).not.toContain('s3cret');
    expect(JSON.stringify(answer)).not.toContain('https://');
  });

  it.each([
    ['another repository than the page', PAGE, 'example-user/repo-1', 'errors.inject.otherPage'],
    ['a list page', githubSender('/example-user?tab=stars'), TOOLKIT, 'errors.inject.otherPage'],
    ['a foreign sender', FOREIGN_SENDER, TOOLKIT, 'errors.messaging.forbidden'],
    ['an extension page', DASHBOARD_SENDER, TOOLKIT, 'errors.messaging.forbidden'],
  ])('refuses %s', async (_label, sender, fullName, error) => {
    const db = getDb();
    await seedLinks(db);

    expect(await ask(router(db), sender, 'links/listByOwner', { fullName })).toEqual({
      success: false,
      error,
    });
  });
});

describe('links/open', () => {
  it('opens the stored URL of a link of the repository on the page in a new tab', async () => {
    const db = getDb();
    await seedLinks(db);
    const openTab = vi.fn(() => Promise.resolve());

    expect(
      await ask(router(db, openTab), PAGE, 'links/open', { fullName: TOOLKIT, id: 'seed-1' }),
    ).toEqual({ success: true, data: { opened: true } });
    expect(openTab).toHaveBeenCalledWith('https://drive.example.test/doc?id=s3cret');
  });

  it.each([
    ['a link of another repository', PAGE, TOOLKIT, 'seed-2', 'errors.links.notFound'],
    ['an unknown link', PAGE, TOOLKIT, 'no-such-link', 'errors.links.notFound'],
    [
      'another repository than the page',
      PAGE,
      'example-user/repo-1',
      'seed-2',
      'errors.inject.otherPage',
    ],
    ['a foreign sender', FOREIGN_SENDER, TOOLKIT, 'seed-1', 'errors.messaging.forbidden'],
    ['an extension page', DASHBOARD_SENDER, TOOLKIT, 'seed-1', 'errors.messaging.forbidden'],
  ])('refuses %s and opens nothing', async (_label, sender, fullName, id, error) => {
    const db = getDb();
    await seedLinks(db);
    const openTab = vi.fn(() => Promise.resolve());

    expect(await ask(router(db, openTab), sender, 'links/open', { fullName, id })).toEqual({
      success: false,
      error,
    });
    expect(openTab).not.toHaveBeenCalled();
  });
});

describe('links/add and links/update', () => {
  it('adds and retitles a link of the repository on the page, answering its host', async () => {
    const db = getDb();
    await seedRepos(db);
    const routed = router(db);

    const added = await ask(routed, PAGE, 'links/add', {
      fullName: TOOLKIT,
      url: ' research.example.test/report ',
    });
    expect(added).toMatchObject({
      success: true,
      data: { link: { host: 'research.example.test', title: 'research.example.test' } },
    });
    expect(JSON.stringify(added)).not.toContain('/report');
    const id = (added as { data: { link: { id: string } } }).data.link.id;

    expect(
      await ask(routed, PAGE, 'links/update', { fullName: TOOLKIT, id, title: 'Report' }),
    ).toMatchObject({ success: true, data: { link: { id, title: 'Report' } } });
    expect(await createLinkStore(db).listByOwner({ repoId: 10 })).toMatchObject([
      { url: 'https://research.example.test/report', title: 'Report' },
    ]);
  });

  it('removes no link from a github.com page (security review M3)', async () => {
    const db = getDb();
    await seedLinks(db);

    expect(
      await ask(router(db), PAGE, 'links/remove', { fullName: TOOLKIT, id: 'seed-1' }),
    ).toEqual({ success: false, error: 'errors.messaging.invalid' });
    expect(await createLinkStore(db).listByOwner({ repoId: 10 })).toHaveLength(1);
  });

  it.each([
    ['javascript:alert(1)', 'errors.links.scheme'],
    ['data:text/html,x', 'errors.links.scheme'],
    ['file:///etc/passwd', 'errors.links.scheme'],
    ['chrome://settings', 'errors.links.scheme'],
    ['https://user:secret@example.test/', 'errors.links.credentials'],
    ['', 'errors.links.empty'],
  ])('refuses the URL %j in the background', async (url, error) => {
    const db = getDb();
    await seedRepos(db);

    expect(await ask(router(db), PAGE, 'links/add', { fullName: TOOLKIT, url })).toEqual({
      success: false,
      error,
    });
    expect(await db.links.count()).toBe(0);
  });

  it('refuses to change a link of another repository, even by its id', async () => {
    const db = getDb();
    await seedLinks(db);
    const other = (await createLinkStore(db).listByOwner({ repoId: 1 }))[0]?.id ?? '';

    expect(
      await ask(router(db), PAGE, 'links/update', { fullName: TOOLKIT, id: other, title: 'x' }),
    ).toEqual({ success: false, error: 'errors.links.notFound' });
    expect(await createLinkStore(db).listByOwner({ repoId: 1 })).toMatchObject([
      { title: 'other.example.test' },
    ]);
  });

  it('refuses links for a repository outside the library', async () => {
    const db = getDb();
    await seedRepos(db);

    expect(
      await ask(router(db), githubSender('/example-org/other'), 'links/add', {
        fullName: 'example-org/other',
        url: 'https://example.test/',
      }),
    ).toEqual({ success: false, error: 'errors.inject.notInLibrary' });
  });
});

// Security review M2 and L1 (D60): links/listByOwner sends the host for a title that is an address
// (its path and query never leave), and '' for a host longer than a DNS name, link by link.
describe('the titles and hosts that leave with links/listByOwner', () => {
  it('sends the host for a title that is an address, and no host too long for a DNS name', async () => {
    const db = getDb();
    await seedRepos(db);
    const links = createLinkStore(db, testStoreDeps(db, 'seed'));
    const raw = 'raw.example.test/o/r/main/notes.md?token=SECRET-TOKEN';
    await links.add({ repoId: 10 }, { url: `https://${raw}`, title: raw });
    await links.add(
      { repoId: 10 },
      { url: `https://${'a'.repeat(300)}.example.test/doc`, title: 'Long host' },
    );

    const answer = await ask(router(db), PAGE, 'links/listByOwner', { fullName: TOOLKIT });

    expect(answer).toMatchObject({
      success: true,
      data: {
        links: [
          { host: 'raw.example.test', title: 'raw.example.test' },
          { host: '', title: 'Long host' },
        ],
      },
    });
    for (const part of ['SECRET-TOKEN', 'notes.md', 'token=']) {
      expect(JSON.stringify(answer)).not.toContain(part);
    }
  });
});
