import { beforeEach, describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { planFor } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testStoreDeps, type TestStoreDeps } from '../../../tests/support/user-data';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { applyBulkPlan } from './bulk-apply';
import { createUndoLog } from './undo-log';

// Review M3: an undo writes back tag revivals first, then the other records, and ends a tag the
// action created (or revived) last, and only when no live membership of it is left. A tag a
// later edit uses stays, reported as `depends`, so no repository silently loses it. What the
// report before the undo says is what the undo does.

const testDb = setupTestDb();
let deps: TestStoreDeps;

const IDS = Array.from({ length: 11 }, (_, index) => index + 1);

beforeEach(async () => {
  deps = testStoreDeps(testDb());
  await testDb().repos.bulkPut(
    IDS.map((id) => sampleRepo({ id, fullName: `example-org/repo-${String(id)}` })),
  );
});

async function tagByName(name: string, ids: readonly number[]): Promise<string> {
  const plan = await planFor(testDb(), { kind: 'addTag', tag: { name } }, ids);
  const applied = await applyBulkPlan(testDb(), plan, deps);
  if (!applied.success || applied.data.entryId === null) {
    throw new Error('Expected an entry.');
  }
  return applied.data.entryId;
}

async function tagIdOf(normalized: string): Promise<string> {
  return (await testDb().tags.where('normalized').equals(normalized).first())?.id ?? '';
}

describe('undo of an action that created a tag (review M3)', () => {
  it('keeps the tag while a later edit uses it, and reports it as depends', async () => {
    const entryId = await tagByName('ml', IDS.slice(0, 10));
    const ml = await tagIdOf('ml');
    deps.clock.advance(1000);
    await createRepoTagStore(testDb(), deps).add(11, ml);

    const report = await createUndoLog(testDb(), deps).inspect(entryId);
    const undone = await createUndoLog(testDb(), deps).undo(entryId);

    const expected = { restored: 10, stale: [{ table: 'tags', repoId: null, reason: 'depends' }] };
    expect(undone).toEqual({ success: true, data: expected });
    expect(report).toMatchObject({ success: true, data: { undoable: 10, stale: expected.stale } });
    expect(await testDb().tags.get(ml)).toMatchObject({ name: 'ml', deletedAt: null });
    const live = await createRepoTagStore(testDb(), deps).listLive();
    expect(live.map((record) => [record.repoId, record.tagId])).toEqual([[11, ml]]);
  });

  it('ends the tag when the undo takes away its last membership', async () => {
    const entryId = await tagByName('ml', [1, 2]);
    const ml = await tagIdOf('ml');

    const undone = await createUndoLog(testDb(), deps).undo(entryId);

    expect(undone).toEqual({ success: true, data: { restored: 3, stale: [] } });
    expect(await testDb().tags.get(ml)).toMatchObject({ deletedAt: expect.any(String) as string });
  });

  it('ends a tag even when a membership of it was taken off by hand since', async () => {
    const entryId = await tagByName('ml', [1, 2]);
    const ml = await tagIdOf('ml');
    deps.clock.advance(1000);
    await createRepoTagStore(testDb(), deps).remove(2, ml);

    const undone = await createUndoLog(testDb(), deps).undo(entryId);

    expect(undone).toEqual({
      success: true,
      data: { restored: 2, stale: [{ table: 'repoTags', repoId: 2, reason: 'edited' }] },
    });
    expect(await testDb().tags.get(ml)).toMatchObject({ deletedAt: expect.any(String) as string });
  });
});
