import { describe, expect, it } from 'vitest';
import { emptyExportFile, linkFixture } from '../../../tests/fixtures/export-file';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { APP_VERSION, successOf } from '../../../tests/support/export-import';
import { USER_NOW, idSequence, testStoreDeps } from '../../../tests/support/user-data';
import { createLinkStore } from '@/features/links/link-store';
import { createTagStore } from '@/features/tags/tag-store';
import type { ExportFile, Link, RepoTag, Tag } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { fixedClock } from '@/shared/time/clock';
import { validateExportFile } from './export-file-schema';
import { importUserData } from './import';
import { previewImport } from './import-preview';

// The merge rules of PRD 3.7 in an import (reviews M1, M2). Tags: one version per id first (last
// write wins), then a name match only for ids this device does not have, and never a deletion of
// another id by name; two tags left with one name keep the smaller id. Links: one URL per owner,
// the smaller id stays and the other ends.
const testDb = setupTestDb();
const T0 = '2026-11-01T10:00:00.000Z';
const T1 = '2026-11-02T10:00:00.000Z';
const IMPORT_NOW = USER_NOW + 3_600_000;
const NONE = { added: 0, updated: 0, unchanged: 0, removed: 0 };

function tag(id: string, name: string, at = T0, deletedAt: string | null = null): Tag {
  return {
    id,
    name,
    normalized: name.toLowerCase(),
    color: null,
    updatedAt: at,
    deletedAt,
    deviceId: 'device-other',
  };
}

function tagged(repoId: number, tagId: string, at = T0, deletedAt: string | null = null): RepoTag {
  return { repoId, tagId, origin: 'manual', updatedAt: at, deletedAt, deviceId: 'device-other' };
}

function importOptions() {
  return { appVersion: APP_VERSION, clock: fixedClock(IMPORT_NOW), newId: idSequence('backup') };
}

async function merge(file: ExportFile) {
  const parsed = await successOf(validateExportFile(file));
  const preview = await successOf(previewImport(testDb(), parsed, 'merge'));
  const outcome = await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));
  return { preview, outcome };
}

async function liveTags(): Promise<readonly Pick<Tag, 'id' | 'name'>[]> {
  const tags = (await testDb().tags.toArray()).filter(isLive);
  return tags.map(({ id, name }) => ({ id, name }));
}

async function liveTagging(): Promise<readonly string[]> {
  const records = (await testDb().repoTags.toArray()).filter(isLive);
  return records.map((record) => `${String(record.repoId)}:${record.tagId}`).toSorted();
}

describe('import merge: tags by id first (review M1)', () => {
  it('keeps a renamed tag and a new tag that took its old name apart (scenario A)', async () => {
    await testDb().tags.put(tag('tag-a', 'ml'));
    await testDb().repoTags.put(tagged(1, 'tag-a'));
    const file = emptyExportFile({
      tags: [tag('tag-a', 'machine-learning', T1), tag('tag-c', 'ml', T1)],
      repoTags: [tagged(1, 'tag-a'), tagged(2, 'tag-c', T1)],
    });

    const { preview, outcome } = await merge(file);

    expect(await liveTags()).toEqual([
      { id: 'tag-a', name: 'machine-learning' },
      { id: 'tag-c', name: 'ml' },
    ]);
    expect(await liveTagging()).toEqual(['1:tag-a', '2:tag-c']);
    expect(preview.collections.tags).toEqual({ ...NONE, added: 1, updated: 1 });
    expect(outcome.preview).toEqual(preview);
  });

  it('never deletes a live local tag because a deleted tag of another id had its name (scenario B)', async () => {
    await testDb().tags.put(tag('tag-a', 'rust'));
    await testDb().repoTags.bulkPut([tagged(1, 'tag-a'), tagged(2, 'tag-a')]);
    const file = emptyExportFile({
      tags: [tag('tag-z', 'rust', T1, T1)],
      repoTags: [tagged(3, 'tag-z', T1, T1)],
    });

    const { preview } = await merge(file);

    expect(await liveTags()).toEqual([{ id: 'tag-a', name: 'rust' }]);
    expect(await testDb().tags.get('tag-z')).toBeUndefined();
    expect(await liveTagging()).toEqual(['1:tag-a', '2:tag-a']);
    expect(await testDb().repoTags.count()).toBe(2);
    expect(preview.collections.tags).toEqual({ ...NONE, unchanged: 1 });
    expect(preview.collections.repoTags).toEqual({ ...NONE, unchanged: 1 });
  });

  it('takes a newer deletion by id, and ends the tag on the repositories this device added', async () => {
    await testDb().tags.put(tag('tag-a', 'rust'));
    await testDb().repoTags.bulkPut([tagged(1, 'tag-a'), tagged(2, 'tag-a')]);
    const file = emptyExportFile({
      tags: [tag('tag-a', 'rust', T1, T1)],
      repoTags: [tagged(1, 'tag-a', T1, T1)],
    });

    await merge(file);

    expect(await liveTags()).toEqual([]);
    expect(await liveTagging()).toEqual([]);
    const ended = await testDb().repoTags.get([2, 'tag-a']);
    expect(ended?.deletedAt).not.toBeNull();
    expect(Date.parse(ended?.updatedAt ?? '')).toBeGreaterThan(Date.parse(T0));
    const revived = await createTagStore(testDb(), testStoreDeps(testDb())).create('Rust');
    expect(revived).toMatchObject({ success: true, data: { id: 'tag-a' } });
    expect(await liveTagging()).toEqual([]);
  });

  it('merges a tag renamed onto the name of another local tag into the smaller id', async () => {
    await testDb().tags.bulkPut([tag('tag-a', 'ml'), tag('tag-b', 'rust')]);
    await testDb().repoTags.bulkPut([tagged(1, 'tag-a'), tagged(2, 'tag-b')]);
    const file = emptyExportFile({
      tags: [tag('tag-a', 'rust', T1)],
      repoTags: [tagged(1, 'tag-a')],
    });

    const { preview } = await merge(file);

    expect(await liveTags()).toEqual([{ id: 'tag-a', name: 'rust' }]);
    expect(await testDb().tags.get('tag-b')).toBeUndefined();
    expect(await liveTagging()).toEqual(['1:tag-a', '2:tag-a']);
    expect(await testDb().repoTags.where('tagId').equals('tag-b').count()).toBe(0);
    expect(preview.collections.tags).toEqual({ ...NONE, updated: 1, removed: 1 });
    expect(preview.mergedTags).toBe(1);
  });

  it('keeps the smaller id when the renamed tag has the larger one', async () => {
    await testDb().tags.bulkPut([tag('tag-a', 'rust'), tag('tag-b', 'ml')]);
    await testDb().repoTags.bulkPut([tagged(1, 'tag-b'), tagged(2, 'tag-a')]);
    const file = emptyExportFile({
      tags: [tag('tag-b', 'Rust', T1)],
      repoTags: [tagged(3, 'tag-b', T1)],
    });

    await merge(file);

    expect(await liveTags()).toEqual([{ id: 'tag-a', name: 'rust' }]);
    expect(await testDb().tags.get('tag-b')).toBeUndefined();
    expect(await liveTagging()).toEqual(['1:tag-a', '2:tag-a', '3:tag-a']);
  });

  it('brings a live tag of an unknown id back under a deleted local tag with its name', async () => {
    await testDb().tags.put(tag('tag-a', 'rust', T1, T1));
    const file = emptyExportFile({
      tags: [tag('tag-z', 'Rust', T0)],
      repoTags: [tagged(3, 'tag-z', T0)],
    });

    await merge(file);

    expect(await liveTags()).toEqual([{ id: 'tag-a', name: 'Rust' }]);
    expect(Date.parse((await testDb().tags.get('tag-a'))?.updatedAt ?? '')).toBeGreaterThan(
      Date.parse(T1),
    );
    expect(await liveTagging()).toEqual(['3:tag-a']);
  });
});

describe('import merge: one URL per owner (review M2)', () => {
  const url = 'https://drive.google.com/file/d/same';

  it('keeps the smaller id of two links with one URL and owner, and ends the other', async () => {
    await testDb().links.put(linkFixture({ id: 'link-b', url, updatedAt: T0 }));
    const file = emptyExportFile({ links: [linkFixture({ id: 'link-a', url, updatedAt: T1 })] });

    const { preview } = await merge(file);

    const links = await testDb().links.toArray();
    expect(links.filter(isLive).map((link) => link.id)).toEqual(['link-a']);
    const ended = links.find((link) => link.id === 'link-b');
    expect(ended?.deletedAt).not.toBeNull();
    expect(Date.parse(ended?.updatedAt ?? '')).toBeGreaterThan(Date.parse(T0));
    expect(preview.collections.links).toEqual({ ...NONE, added: 1, updated: 1 });
    expect(preview.duplicateLinks).toBe(1);
  });

  it('writes an incoming duplicate with the larger id as an ended link', async () => {
    await testDb().links.put(linkFixture({ id: 'link-a', url, updatedAt: T0 }));
    const file = emptyExportFile({ links: [linkFixture({ id: 'link-b', url, updatedAt: T1 })] });

    await merge(file);

    const live = (await testDb().links.toArray()).filter(isLive);
    expect(live.map((link) => link.id)).toEqual(['link-a']);
    expect((await testDb().links.get('link-b'))?.deletedAt).not.toBeNull();
  });

  it('keeps every link when a merge passes 50 on one owner, and only the local add is blocked', async () => {
    const links = (prefix: string, count: number): readonly Link[] =>
      Array.from({ length: count }, (_, index) =>
        linkFixture({
          id: `${prefix}-${String(index)}`,
          url: `https://example.com/${prefix}/${String(index)}`,
          position: index,
        }),
      );
    await testDb().links.bulkPut([...links('local', 30)]);

    await merge(emptyExportFile({ links: links('file', 30) }));

    expect((await testDb().links.toArray()).filter(isLive)).toHaveLength(60);
    const added = await createLinkStore(testDb(), testStoreDeps(testDb())).add(
      { repoId: 101 },
      { url: 'https://example.com/one-more' },
    );
    expect(added).toMatchObject({ success: false, error: { code: 'limit' } });
  });
});
