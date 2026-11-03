import { beforeEach, describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { liveState } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testStoreDeps, type TestStoreDeps } from '../../../tests/support/user-data';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import { createTagActions } from './tag-actions';
import { createUndoLog } from './undo-log';

// T6.06: deleting and merging tags go through the undo log. The tag store does the work, inside
// a transaction that also records what it changed, so deleting a tag that is in use can be
// undone: the tag and its repositories come back.

const testDb = setupTestDb();
let deps: TestStoreDeps;

function tags() {
  return createTagStore(testDb(), deps);
}

function repoTags() {
  return createRepoTagStore(testDb(), deps);
}

async function tagId(name: string): Promise<string> {
  const created = await tags().create(name, 'rose');
  if (!created.success) {
    throw new Error('Expected a tag.');
  }
  return created.data.id;
}

async function undo(entryId: string | null) {
  deps.clock.advance(60_000);
  return createUndoLog(testDb(), deps).undo(entryId ?? '');
}

beforeEach(async () => {
  deps = testStoreDeps(testDb());
  await testDb().repos.bulkPut(
    [1, 2, 3].map((id) => sampleRepo({ id, fullName: `example-org/repo-${String(id)}` })),
  );
});

describe('createTagActions: delete', () => {
  it('deletes a tag in use and records an entry that undoes it', async () => {
    const react = await tagId('React');
    await repoTags().add(1, react);
    await repoTags().add(2, react, 'suggested');
    const before = await liveState(testDb());

    const removed = await createTagActions(testDb(), deps).remove(react);

    expect(removed.success).toBe(true);
    expect(await tags().list()).toEqual([]);
    expect(await repoTags().listLive()).toEqual([]);
    const [entry] = await testDb().undoLog.toArray();
    expect(entry?.id).toBe(removed.success ? removed.data.entryId : null);
    expect(entry?.label).toEqual({ action: 'deleteTag', count: 2, name: 'React', target: null });

    const undone = await undo(removed.success ? removed.data.entryId : null);

    expect(undone.success && undone.data.stale).toEqual([]);
    expect(await liveState(testDb())).toEqual(before);
    expect(await tags().findById(react)).toMatchObject({ name: 'React', color: 'rose' });
  });

  it('refuses a tag that does not exist and records nothing', async () => {
    const removed = await createTagActions(testDb(), deps).remove('tag-missing');

    expect(removed).toEqual({
      success: false,
      error: { code: 'not-found', messageKey: 'errors.tags.notFound' },
    });
    expect(await testDb().undoLog.count()).toBe(0);
  });

  it('gives the repositories back to a tag that was created again under that name', async () => {
    const react = await tagId('React');
    await repoTags().add(1, react);
    const removed = await createTagActions(testDb(), deps).remove(react);
    deps.clock.advance(1000);
    await tags().create('react');

    const undone = await undo(removed.success ? removed.data.entryId : null);

    expect(undone.success && undone.data.stale).toEqual([
      { table: 'tags', repoId: null, reason: 'edited' },
    ]);
    expect(await tags().findById(react)).toMatchObject({ name: 'react' });
    expect((await repoTags().listLive()).map((record) => record.repoId)).toEqual([1]);
  });

  it('leaves the repositories when their tag was deleted again since', async () => {
    const react = await tagId('React');
    await repoTags().add(1, react);
    const removed = await createTagActions(testDb(), deps).remove(react);
    deps.clock.advance(1000);
    await tags().create('React');
    await tags().remove(react);

    const undone = await undo(removed.success ? removed.data.entryId : null);

    expect(undone.success && undone.data).toEqual({
      restored: 0,
      stale: [
        { table: 'tags', repoId: null, reason: 'edited' },
        { table: 'repoTags', repoId: 1, reason: 'depends' },
      ],
    });
    expect(await repoTags().listLive()).toEqual([]);
  });
});

describe('createTagActions: merge', () => {
  it('merges a tag into another and records an entry that undoes it', async () => {
    const js = await tagId('JS');
    const javascript = await tagId('JavaScript');
    await repoTags().add(1, js);
    await repoTags().add(1, javascript);
    await repoTags().add(2, js, 'suggested');
    const before = await liveState(testDb());

    const merged = await createTagActions(testDb(), deps).merge(js, javascript);

    expect(merged.success && merged.data.tag?.id).toBe(javascript);
    expect((await repoTags().listLive()).map((record) => [record.repoId, record.tagId])).toEqual([
      [1, javascript],
      [2, javascript],
    ]);
    const [entry] = await testDb().undoLog.toArray();
    expect(entry?.label).toEqual({
      action: 'mergeTag',
      count: 2,
      name: 'JS',
      target: 'JavaScript',
    });

    const undone = await undo(merged.success ? merged.data.entryId : null);

    expect(undone.success && undone.data.stale).toEqual([]);
    expect(await liveState(testDb())).toEqual(before);
  });

  it('refuses to merge a tag into itself and records nothing', async () => {
    const js = await tagId('JS');

    const merged = await createTagActions(testDb(), deps).merge(js, js);

    expect(merged.success ? null : merged.error.code).toBe('same-tag');
    expect(await testDb().undoLog.count()).toBe(0);
  });
});
