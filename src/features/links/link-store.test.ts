import { describe, expect, it } from 'vitest';
import { deepFreeze } from '../../../tests/fixtures/corpus';
import { folderFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import type { Link } from '@/shared/db/types';
import { MAX_LINKS_PER_OWNER, createLinkStore } from './link-store';

const testDb = setupTestDb();
const REPO = { repoId: 1001 } as const;

function setup() {
  const deps = testStoreDeps(testDb(), 'link');
  return { ...deps, links: createLinkStore(testDb(), deps) };
}

function added(result: { readonly success: boolean; readonly data?: Link }): Link {
  if (result.data === undefined) {
    throw new Error('expected a link');
  }
  return result.data;
}

const urlsOf = (links: readonly Link[]) => links.map((link) => link.url);

describe('link-store: add', () => {
  it('adds a normalized link to a repository, at the end, titled by its hostname', async () => {
    const { links } = setup();

    const link = added(await links.add(REPO, deepFreeze({ url: ' drive.google.com/file/d/abc ' })));

    expect(link).toEqual({
      id: 'link-1',
      repoId: 1001,
      folderId: null,
      url: 'https://drive.google.com/file/d/abc',
      title: 'drive.google.com',
      position: 1024,
      createdAt: USER_NOW_ISO,
      updatedAt: USER_NOW_ISO,
      deletedAt: null,
      deviceId: TEST_DEVICE,
    });
    expect(await links.listByOwner(REPO)).toEqual([link]);
  });

  it('refuses a forbidden scheme and stores nothing', async () => {
    const { links } = setup();

    expect(await links.add(REPO, { url: '  JAVASCRIPT:alert(1)', title: 'x' })).toEqual({
      success: false,
      error: { code: 'invalid-url', issue: 'scheme', messageKey: 'errors.links.scheme' },
    });
    expect(await links.findAll()).toEqual([]);
  });

  it('refuses a title over 200 characters', async () => {
    const { links } = setup();

    expect(await links.add(REPO, { url: 'example.com', title: 'x'.repeat(201) })).toMatchObject({
      success: false,
      error: { code: 'title-too-long', max: 200, messageKey: 'errors.links.titleTooLong' },
    });
  });

  it('refuses a URL that the owner already has, compared after normalization', async () => {
    const { links } = setup();
    const first = added(await links.add(REPO, { url: 'https://example.com/x' }));

    expect(await links.add(REPO, { url: 'EXAMPLE.com/x' })).toEqual({
      success: false,
      error: { code: 'duplicate', existingId: first.id, messageKey: 'errors.links.duplicate' },
    });
    expect((await links.add({ repoId: 1002 }, { url: 'example.com/x' })).success).toBe(true);
  });

  it(`refuses link ${String(MAX_LINKS_PER_OWNER + 1)} of an owner; tombstones do not count`, async () => {
    const { links } = setup();
    for (let index = 0; index < MAX_LINKS_PER_OWNER; index += 1) {
      await links.add(REPO, { url: `example.com/${String(index)}` });
    }

    expect(await links.add(REPO, { url: 'example.com/one-more' })).toEqual({
      success: false,
      error: { code: 'limit', max: 50, messageKey: 'errors.links.limit' },
    });
    await links.remove('link-1');
    expect((await links.add(REPO, { url: 'example.com/one-more' })).success).toBe(true);
    expect(await links.listByOwner(REPO)).toHaveLength(50);
  });

  it('adds links to a folder owner with the same rules (T4.13)', async () => {
    const { links } = setup();
    await testDb().folders.put(folderFixture('folder-1'));
    await links.add({ folderId: 'folder-1' }, { url: 'example.com/a' });

    expect(urlsOf(await links.listByOwner({ folderId: 'folder-1' }))).toEqual([
      'https://example.com/a',
    ]);
    expect(await links.listByOwner(REPO)).toEqual([]);
    expect(await links.add({ folderId: 'folder-1' }, { url: 'EXAMPLE.com/a' })).toMatchObject({
      error: { code: 'duplicate' },
    });
  });

  it('refuses a link on a folder that does not exist or was deleted, and writes nothing', async () => {
    const { links } = setup();
    await testDb().folders.put(
      folderFixture('folder-gone', { deletedAt: '2026-11-02T10:00:00.000Z' }),
    );
    const refused = {
      success: false,
      error: { code: 'owner-not-found', messageKey: 'errors.folders.notFound' },
    };

    expect(await links.add({ folderId: 'folder-gone' }, { url: 'example.com/a' })).toEqual(refused);
    expect(await links.add({ folderId: 'missing' }, { url: 'example.com/a' })).toEqual(refused);
    expect(await links.findAll()).toEqual([]);
  });
});

describe('link-store: edit, remove and move', () => {
  it('edits the title; an empty title becomes the hostname', async () => {
    const { links, clock } = setup();
    const link = added(await links.add(REPO, { url: 'example.com/doc', title: 'Doc' }));
    clock.advance(1000);

    expect(added(await links.updateTitle(link.id, '  מחקר מתחרים '))).toMatchObject({
      title: 'מחקר מתחרים',
      updatedAt: stampAt(1000),
    });
    expect(added(await links.updateTitle(link.id, ''))).toMatchObject({ title: 'example.com' });
    expect(await links.updateTitle(link.id, 'x'.repeat(201))).toMatchObject({ success: false });
  });

  it('removes a link as a tombstone', async () => {
    const { links, clock } = setup();
    const link = added(await links.add(REPO, { url: 'example.com' }));
    clock.advance(1000);

    expect(await links.remove(link.id)).toEqual({ success: true, data: undefined });

    expect(await links.listByOwner(REPO)).toEqual([]);
    expect(await links.listLive()).toEqual([]);
    expect(await links.findAll()).toMatchObject([
      { id: link.id, deletedAt: stampAt(1000), updatedAt: stampAt(1000) },
    ]);
  });

  it('answers not-found for an unknown or removed link', async () => {
    const { links } = setup();
    const link = added(await links.add(REPO, { url: 'example.com' }));
    await links.remove(link.id);
    const notFound = { success: false, error: { code: 'not-found' } };

    expect(await links.remove('missing')).toMatchObject(notFound);
    expect(await links.updateTitle(link.id, 'title')).toMatchObject(notFound);
    expect(await links.move(link.id, 0)).toMatchObject(notFound);
  });

  it('moves a link by writing that one record only', async () => {
    const { links, clock } = setup();
    for (const path of ['a', 'b', 'c']) {
      await links.add(REPO, { url: `example.com/${path}` });
    }
    const before = await links.listByOwner(REPO);
    clock.advance(1000);

    const moved = await links.move('link-3', 0);

    expect(moved.success && urlsOf(moved.data)).toEqual([
      'https://example.com/c',
      'https://example.com/a',
      'https://example.com/b',
    ]);
    const after = await links.findAll();
    const changed = after.filter((link) => !before.some((old) => old.updatedAt === link.updatedAt));
    expect(changed.map((link) => link.id)).toEqual(['link-3']);
  });

  it('renumbers the owner when there is no room between the neighbours', async () => {
    const { links } = setup();
    const base = added(await links.add(REPO, { url: 'example.com/a' }));
    await testDb().links.bulkPut([
      { ...base, id: 'tight-1', url: 'https://example.com/b', position: base.position + 1e-7 },
      { ...base, id: 'tight-2', url: 'https://example.com/c', position: base.position + 2 },
    ]);

    const moved = await links.move('tight-2', 1);

    expect(moved.success && moved.data.map((link) => [link.id, link.position])).toEqual([
      [base.id, 1024],
      ['tight-2', 2048],
      ['tight-1', 3072],
    ]);
  });
});
