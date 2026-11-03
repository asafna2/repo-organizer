import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import { createDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import type { Result } from '@/shared/result';
import { createRepoTagStore } from './repo-tag-store';
import { createTagStore } from './tag-store';

const testDb = setupTestDb();

function stores() {
  const deps = testStoreDeps(testDb(), 'tag');
  return {
    ...deps,
    tags: createTagStore(testDb(), deps),
    repoTags: createRepoTagStore(testDb(), deps),
  };
}

function created<E>(result: Result<Tag, E>): Tag {
  if (!result.success) {
    throw new Error('expected a tag');
  }
  return result.data;
}

describe('tag-store: create', () => {
  it('creates a live tag with the clean name, its normalized form and SyncMeta', async () => {
    const { tags } = stores();

    const tag = created(await tags.create('  React   Native ', 'mint'));

    expect(tag).toEqual({
      id: 'tag-1',
      name: 'React Native',
      normalized: 'react native',
      color: 'mint',
      updatedAt: USER_NOW_ISO,
      deletedAt: null,
      deviceId: TEST_DEVICE,
    });
    expect(await tags.list()).toEqual([tag]);
    expect(await tags.findByName('REACT native')).toEqual(tag);
  });

  it('refuses a second tag with the same normalized name and points to the first', async () => {
    const { tags } = stores();
    const first = created(await tags.create('React'));

    const second = await tags.create('  react ');

    expect(second).toMatchObject({ success: false, error: { code: 'exists', existing: first } });
    expect(await tags.list()).toHaveLength(1);
  });

  it('refuses an empty or too long name with a message key', async () => {
    const { tags } = stores();

    expect(await tags.create('   ')).toMatchObject({
      success: false,
      error: { code: 'invalid-name', issue: 'empty', messageKey: 'errors.tags.empty' },
    });
    expect(await tags.create('x'.repeat(41))).toMatchObject({
      success: false,
      error: { code: 'invalid-name', issue: 'too-long', messageKey: 'errors.tags.tooLong' },
    });
    expect(await tags.findAll()).toEqual([]);
  });

  it('ensure returns the live tag of that name, or creates it (create while typing)', async () => {
    const { tags } = stores();
    const first = created(await tags.ensure('cli'));

    expect(created(await tags.ensure(' CLI '))).toEqual(first);
    expect(created(await tags.ensure('tui')).id).toBe('tag-2');
  });

  it('revives a tombstone of the same name with the same id instead of a new tag', async () => {
    const { tags, clock } = stores();
    const original = created(await tags.create('Parsers', 'rose'));
    await tags.remove(original.id);
    clock.advance(60_000);

    const revived = created(await tags.create('parsers'));

    expect(revived).toMatchObject({
      id: original.id,
      name: 'parsers',
      color: null,
      deletedAt: null,
      updatedAt: stampAt(60_000),
    });
    expect(await tags.findAll()).toHaveLength(1);
  });
});

describe('tag-store: rename, color and merge', () => {
  it('renames a tag, also when only the case changes', async () => {
    const { tags } = stores();
    const tag = created(await tags.create('cli'));

    expect(created(await tags.rename(tag.id, 'command line'))).toMatchObject({
      id: tag.id,
      name: 'command line',
      normalized: 'command line',
    });
    expect(created(await tags.rename(tag.id, 'Command Line'))).toMatchObject({
      name: 'Command Line',
      normalized: 'command line',
    });
  });

  it('suggests a merge when the new name is the name of another live tag', async () => {
    const { tags } = stores();
    const source = created(await tags.create('js'));
    const target = created(await tags.create('JavaScript'));

    const result = await tags.rename(source.id, 'javascript');

    expect(result).toEqual({
      success: false,
      error: {
        code: 'merge-suggested',
        source,
        target,
        messageKey: 'errors.tags.mergeSuggested',
      },
    });
    expect(await tags.findById(source.id)).toEqual(source);
  });

  it('merges one tag into another: repos move over and the source becomes a tombstone', async () => {
    const { tags, repoTags } = stores();
    const source = created(await tags.create('js'));
    const target = created(await tags.create('javascript'));
    await repoTags.add(1, source.id);
    await repoTags.add(2, source.id);
    await repoTags.add(2, target.id);

    const merged = await tags.merge(source.id, target.id);

    expect(merged).toEqual({ success: true, data: target });
    expect((await repoTags.listLive()).map((link) => [link.repoId, link.tagId])).toEqual([
      [1, target.id],
      [2, target.id],
    ]);
    expect(await tags.findById(source.id)).toBeNull();
    expect((await tags.findAll()).find((tag) => tag.id === source.id)?.deletedAt).not.toBeNull();
  });

  it('renaming onto the name of a deleted tag revives it and merges the renamed tag into it', async () => {
    const { tags, repoTags } = stores();
    const old = created(await tags.create('ml'));
    await tags.remove(old.id);
    const renamed = created(await tags.create('machine-learning', 'sky'));
    await repoTags.add(7, renamed.id);

    const result = created(await tags.rename(renamed.id, 'ML'));

    expect(result).toMatchObject({ id: old.id, name: 'ML', color: 'sky', deletedAt: null });
    expect(await tags.list()).toEqual([result]);
    expect((await repoTags.listByRepo(7)).map((link) => link.tagId)).toEqual([old.id]);
  });

  it('changes the color, and clears it', async () => {
    const { tags } = stores();
    const tag = created(await tags.create('ui'));

    expect(created(await tags.setColor(tag.id, 'butter')).color).toBe('butter');
    expect(created(await tags.setColor(tag.id, null)).color).toBeNull();
  });

  it('answers not-found for an unknown or deleted tag', async () => {
    const { tags } = stores();
    const tag = created(await tags.create('gone'));
    await tags.remove(tag.id);
    const notFound = { success: false, error: { code: 'not-found' } };

    expect(await tags.rename(tag.id, 'back')).toMatchObject(notFound);
    expect(await tags.setColor('missing', 'rose')).toMatchObject(notFound);
    expect(await tags.merge(tag.id, 'missing')).toMatchObject(notFound);
    expect(await tags.remove('missing')).toMatchObject(notFound);
  });

  it('refuses to merge a tag into itself', async () => {
    const { tags } = stores();
    const tag = created(await tags.create('same'));

    expect(await tags.merge(tag.id, tag.id)).toMatchObject({ success: false });
    expect(await tags.findById(tag.id)).toEqual(tag);
  });
});

describe('tag-store: remove', () => {
  it('leaves a tombstone and removes the tag from every repository', async () => {
    const { tags, repoTags, clock } = stores();
    const tag = created(await tags.create('temp'));
    await repoTags.add(1, tag.id);
    clock.advance(1000);

    expect(await tags.remove(tag.id)).toEqual({ success: true, data: undefined });

    expect(await tags.list()).toEqual([]);
    expect(await tags.findAll()).toEqual([
      { ...tag, updatedAt: stampAt(1000), deletedAt: stampAt(1000) },
    ]);
    expect(await repoTags.listByRepo(1)).toEqual([]);
    expect(await repoTags.findAll()).toHaveLength(1);
  });

  it('lists live tags by normalized name', async () => {
    const { tags } = stores();
    await tags.create('zeta');
    await tags.create('Alpha');
    await tags.create('מדריכים');

    expect((await tags.list()).map((tag) => tag.name)).toEqual(['Alpha', 'zeta', 'מדריכים']);
  });
});

// Review L9: the name stays unique when two contexts (two connections, as the dashboard and the
// background have) create one name at the same time: IndexedDB runs the two write transactions
// one after the other, and the second sees the first tag.
describe('tag-store: two connections at once', () => {
  it('creates one tag when two connections create the same name together', async () => {
    const other = createDb(testDb().name);
    try {
      const here = createTagStore(testDb(), testStoreDeps(testDb(), 'here'));
      const there = createTagStore(other, testStoreDeps(other, 'there'));

      const results = await Promise.all([here.create('Rust'), there.create('rust')]);

      expect(results.filter((result) => result.success)).toHaveLength(1);
      expect(results.filter((result) => !result.success)).toMatchObject([
        { success: false, error: { code: 'exists' } },
      ]);
      expect(await testDb().tags.count()).toBe(1);
    } finally {
      other.close();
    }
  });
});
