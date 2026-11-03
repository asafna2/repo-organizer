// T7.16, FR-17: the panel of a repository page reads and changes the links of that repository
// only. The background validates every URL with the one link schema, so a forbidden scheme is
// refused even when the UI is bypassed, and a foreign sender gets nothing.
import { describe, expect, it } from 'vitest';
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

function router(db: RepoOrganizerDb) {
  const { meta, newId } = testStoreDeps(db, 'link');
  return appRouter(createLinkHandlers({ db, storeDeps: { meta, newId } }));
}

async function seedLinks(db: RepoOrganizerDb) {
  await seedRepos(db);
  const links = createLinkStore(db, testStoreDeps(db, 'seed'));
  await links.add({ repoId: 10 }, { url: 'https://drive.example.test/doc', title: 'Plan' });
  await links.add({ repoId: 1 }, { url: 'https://other.example.test/' });
}

describe('links/listByOwner', () => {
  it('lists the links of the repository on the page', async () => {
    const db = getDb();
    await seedLinks(db);

    expect(await ask(router(db), PAGE, 'links/listByOwner', { fullName: TOOLKIT })).toEqual({
      success: true,
      data: {
        links: [
          {
            id: 'seed-1',
            url: 'https://drive.example.test/doc',
            title: 'Plan',
            position: expect.any(Number) as number,
          },
        ],
      },
    });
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

describe('links/add, links/update and links/remove', () => {
  it('adds, retitles and removes a link of the repository on the page', async () => {
    const db = getDb();
    await seedRepos(db);
    const routed = router(db);

    const added = await ask(routed, PAGE, 'links/add', {
      fullName: TOOLKIT,
      url: ' research.example.test/report ',
    });
    expect(added).toMatchObject({
      success: true,
      data: {
        link: { url: 'https://research.example.test/report', title: 'research.example.test' },
      },
    });
    const id = (added as { data: { link: { id: string } } }).data.link.id;

    expect(
      await ask(routed, PAGE, 'links/update', { fullName: TOOLKIT, id, title: 'Report' }),
    ).toMatchObject({ success: true, data: { link: { id, title: 'Report' } } });
    expect(await ask(routed, PAGE, 'links/remove', { fullName: TOOLKIT, id })).toEqual({
      success: true,
      data: { removed: true },
    });
    expect(await createLinkStore(db).listByOwner({ repoId: 10 })).toEqual([]);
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
    expect(await ask(router(db), PAGE, 'links/remove', { fullName: TOOLKIT, id: other })).toEqual({
      success: false,
      error: 'errors.links.notFound',
    });
    expect(await createLinkStore(db).listByOwner({ repoId: 1 })).toHaveLength(1);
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
