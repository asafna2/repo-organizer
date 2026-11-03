import { describe, expect, it } from 'vitest';
import { deepFreeze } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { TEST_DEVICE, stampAt, testStoreDeps } from '../../../tests/support/user-data';
import { createDb } from '@/shared/db/db';
import { createRepoTagStore } from './repo-tag-store';
import { createTagStore } from './tag-store';

const testDb = setupTestDb();

/**
 * Three tags made by a store with its own source. The device's stamp high-water mark is shared
 * through the database (review M4), so the tagging stamps come after the three tags: the first is
 * `stampAt(3)` while the clock stays at USER_NOW.
 */
async function setup() {
  const tags = createTagStore(testDb(), testStoreDeps(testDb(), 'tag'));
  let ids: readonly string[] = [];
  for (const name of ['alpha', 'beta', 'gamma']) {
    const result = await tags.create(name);
    ids = [...ids, result.success ? result.data.id : 'missing'];
  }
  const deps = testStoreDeps(testDb(), 'unused');
  return { ...deps, tags, ids, repoTags: createRepoTagStore(testDb(), deps) };
}

const tagIdsOf = (links: readonly { readonly tagId: string }[]) => links.map((link) => link.tagId);

describe('repo-tag-store: add and remove', () => {
  it('adds a tag to a repository as a live manual record', async () => {
    const { repoTags, ids } = await setup();
    const [alpha = ''] = ids;

    const added = await repoTags.add(1001, alpha);

    expect(added).toEqual({
      success: true,
      data: {
        repoId: 1001,
        tagId: alpha,
        origin: 'manual',
        updatedAt: stampAt(3),
        deletedAt: null,
        deviceId: TEST_DEVICE,
      },
    });
    expect(await repoTags.listByRepo(1001)).toHaveLength(1);
  });

  it('is idempotent: adding the same tag again changes nothing', async () => {
    const { repoTags, ids, clock } = await setup();
    const [alpha = ''] = ids;
    const first = await repoTags.add(1001, alpha);
    clock.advance(5000);

    const again = await repoTags.add(1001, alpha, 'suggested');

    expect(again).toEqual(first);
    expect(await repoTags.findAll()).toHaveLength(1);
  });

  it('refuses a tag that does not exist or was deleted', async () => {
    const { repoTags, tags, ids } = await setup();
    const [alpha = ''] = ids;
    await tags.remove(alpha);

    for (const tagId of [alpha, 'missing']) {
      expect(await repoTags.add(1001, tagId)).toMatchObject({
        success: false,
        error: { code: 'tag-not-found', messageKey: 'errors.tags.notFound' },
      });
    }
    expect(await repoTags.listLive()).toEqual([]);
  });

  it('removes a tag as a tombstone, idempotently, and adds it back later', async () => {
    const { repoTags, ids, clock } = await setup();
    const [alpha = ''] = ids;
    await repoTags.add(1001, alpha);
    clock.advance(1000);

    expect((await repoTags.remove(1001, alpha)).success).toBe(true);
    expect((await repoTags.remove(1001, alpha)).success).toBe(true);
    expect(await repoTags.listByRepo(1001)).toEqual([]);
    expect(await repoTags.findAll()).toMatchObject([{ deletedAt: stampAt(1000) }]);

    clock.advance(1000);
    await repoTags.add(1001, alpha);
    expect(await repoTags.listByRepo(1001)).toMatchObject([
      { tagId: alpha, deletedAt: null, updatedAt: stampAt(2000) },
    ]);
  });
});

describe('repo-tag-store: setTags', () => {
  it('replaces the tags of a repository: adds the new ones and removes the rest', async () => {
    const { repoTags, ids } = await setup();
    const [alpha = '', beta = '', gamma = ''] = ids;
    await repoTags.setTags(1001, [alpha, beta]);

    const result = await repoTags.setTags(1001, deepFreeze([beta, gamma]));

    expect(result.success && tagIdsOf(result.data).toSorted()).toEqual([beta, gamma].toSorted());
    expect(tagIdsOf(await repoTags.listByRepo(1001)).toSorted()).toEqual([beta, gamma].toSorted());
  });

  it('keeps a removed tag removed after a reload (regression of BGSM #76)', async () => {
    const { repoTags, ids } = await setup();
    const [alpha = '', beta = ''] = ids;
    await repoTags.setTags(1001, [alpha, beta]);
    await repoTags.setTags(1001, [alpha]);

    const reopened = createDb(testDb().name);
    try {
      const reloaded = createRepoTagStore(reopened);
      expect(tagIdsOf(await reloaded.listByRepo(1001))).toEqual([alpha]);
      expect(await reloaded.findAll()).toHaveLength(2);
    } finally {
      reopened.close();
    }
  });

  it('removes every tag when given none, and refuses unknown tags without a change', async () => {
    const { repoTags, ids } = await setup();
    const [alpha = ''] = ids;
    await repoTags.setTags(1001, [alpha]);

    expect(await repoTags.setTags(1001, [alpha, 'missing'])).toMatchObject({
      success: false,
      error: { code: 'tag-not-found' },
    });
    expect(tagIdsOf(await repoTags.listByRepo(1001))).toEqual([alpha]);

    await repoTags.setTags(1001, []);
    expect(await repoTags.listByRepo(1001)).toEqual([]);
  });

  it('keeps the tags of other repositories', async () => {
    const { repoTags, ids } = await setup();
    const [alpha = ''] = ids;
    await repoTags.add(1, alpha);
    await repoTags.add(2, alpha);

    await repoTags.setTags(1, []);

    expect((await repoTags.listLive()).map((link) => link.repoId)).toEqual([2]);
  });
});
