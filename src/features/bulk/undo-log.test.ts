import { beforeEach, describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { itemsOf, liveState, planFor } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW,
  testStoreDeps,
  type TestStoreDeps,
} from '../../../tests/support/user-data';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import { userStoreContext } from '@/shared/db/user-store';
import { applyBulkPlan } from './bulk-apply';
import { recordUnstar } from './unstar-local';
import { UNDO_LIMITS, createUndoLog } from './undo-log';
import { undoEntrySchema, undoItemSchema } from './undo-schema';

// T6.05, D21: the undo log keeps the newest 20 entries for 7 days, survives a closed tab (it is
// in IndexedDB), and reports what can no longer be undone because it was edited later: undo
// leaves those records alone and restores the rest. Review M4 and L1: an entry is a header and
// its items, the list reads headers only, and the report before an undo is a read-only answer.

const testDb = setupTestDb();
let deps: TestStoreDeps;
let react = '';

const DAY = 24 * 60 * 60_000;

function repoTags() {
  return createRepoTagStore(testDb(), deps);
}

async function tagRepos(ids: readonly number[]): Promise<string> {
  const plan = await planFor(testDb(), { kind: 'addTag', tag: { id: react } }, ids);
  const applied = await applyBulkPlan(testDb(), plan, deps);
  if (!applied.success || applied.data.entryId === null) {
    throw new Error('Expected an entry.');
  }
  return applied.data.entryId;
}

async function untagRepos(ids: readonly number[]): Promise<string> {
  const plan = await planFor(testDb(), { kind: 'removeTag', tagId: react }, ids);
  const applied = await applyBulkPlan(testDb(), plan, deps);
  if (!applied.success || applied.data.entryId === null) {
    throw new Error('Expected an entry.');
  }
  return applied.data.entryId;
}

/** The local half of an unstar of repository 1, as the runner records it after a DELETE. */
async function unstarEntry(): Promise<string> {
  const ctx = userStoreContext(testDb(), deps);
  const item = { repoId: 1, fullName: 'example-org/repo-1' };
  const recorded = await recordUnstar(ctx, deps.clock, null, item, true);
  if (!recorded.success || recorded.data.entryId === null) {
    throw new Error('Expected an unstar entry.');
  }
  return recorded.data.entryId;
}

beforeEach(async () => {
  deps = testStoreDeps(testDb());
  await testDb().repos.bulkPut(
    [1, 2, 3].map((id) => sampleRepo({ id, fullName: `example-org/repo-${String(id)}` })),
  );
  const created = await createTagStore(testDb(), deps).create('React');
  react = created.success ? created.data.id : '';
});

describe('undo log retention (D21)', () => {
  it('keeps 20 entries or 7 days', () => {
    expect(UNDO_LIMITS).toEqual({ maxEntries: 20, maxAgeMs: 7 * DAY });
  });

  it('keeps the newest 20 entries, lists them newest first, and drops the items of the rest', async () => {
    let ids: readonly string[] = [];
    for (let round = 0; round < 21; round += 1) {
      deps.clock.advance(1000);
      const id = round % 2 === 0 ? await tagRepos([1]) : await untagRepos([1]);
      ids = [id, ...ids];
    }

    const listed = await createUndoLog(testDb(), deps).list();

    expect(listed.map((entry) => entry.id)).toEqual(ids.slice(0, 20));
    expect(await testDb().undoLog.count()).toBe(20);
    expect(await itemsOf(testDb(), ids[20] ?? '')).toEqual([]);
    expect(await testDb().undoItems.count()).toBe(20);
  });

  it('orders entries of the same millisecond by when they were made', async () => {
    const first = await tagRepos([1]);
    const second = await untagRepos([1]);
    const third = await tagRepos([2]);

    const listed = await createUndoLog(testDb(), deps).list();

    expect(listed.map((entry) => entry.id)).toEqual([third, second, first]);
    const times = listed.map((entry) => Date.parse(entry.createdAt));
    expect(times).toEqual([USER_NOW + 2, USER_NOW + 1, USER_NOW]);
  });

  it('stops listing an entry after 7 days and deletes it with the next write', async () => {
    const old = await tagRepos([1]);
    deps.clock.advance(7 * DAY + 1);

    expect(await createUndoLog(testDb(), deps).list()).toEqual([]);
    const undone = await createUndoLog(testDb(), deps).undo(old);
    expect(undone).toEqual({
      success: false,
      error: { code: 'gone', messageKey: 'errors.bulk.undoGone' },
    });

    const fresh = await tagRepos([2]);
    expect((await testDb().undoLog.toArray()).map((entry) => entry.id)).toEqual([fresh]);
    expect(await itemsOf(testDb(), old)).toEqual([]);
  });

  it('lists headers only: the label, never the records of the entry', async () => {
    await tagRepos([1, 2, 3]);

    const [entry] = await createUndoLog(testDb(), deps).list();

    expect(Object.keys(entry ?? {}).toSorted()).toEqual(['createdAt', 'id', 'label']);
    expect(entry?.label).toEqual({ action: 'addTag', count: 3, name: 'React', target: null });
  });
});

describe('undo after later edits', () => {
  it('reports what a later edit took over, without changing anything', async () => {
    const entry = await tagRepos([1, 2]);
    deps.clock.advance(1000);
    await repoTags().remove(1, react);
    const before = await liveState(testDb());

    const report = await createUndoLog(testDb(), deps).inspect(entry);

    expect(report).toMatchObject({
      success: true,
      data: {
        needsGitHub: false,
        undoable: 1,
        stale: [{ table: 'repoTags', repoId: 1, reason: 'edited' }],
      },
    });
    expect(report.success && report.data.entry.id).toBe(entry);
    expect(await liveState(testDb())).toEqual(before);
  });

  it('takes no stamp while it inspects: the next write is stamped at the clock', async () => {
    const entry = await tagRepos([1, 2, 3]);
    deps.clock.advance(60_000);

    expect((await createUndoLog(testDb(), deps).inspect(entry)).success).toBe(true);
    await repoTags().remove(1, react);

    expect(await testDb().repoTags.get([1, react])).toMatchObject({
      updatedAt: new Date(deps.clock.now()).toISOString(),
      deviceId: TEST_DEVICE,
    });
  });

  it('undoes the rest and leaves the later edit as it is', async () => {
    const entry = await tagRepos([1, 2]);
    deps.clock.advance(1000);
    await repoTags().remove(1, react);
    await repoTags().add(1, react, 'suggested');
    const edited = await testDb().repoTags.get([1, react]);

    const undone = await createUndoLog(testDb(), deps).undo(entry);

    expect(undone).toEqual({
      success: true,
      data: { restored: 1, stale: [{ table: 'repoTags', repoId: 1, reason: 'edited' }] },
    });
    expect(await testDb().repoTags.get([1, react])).toEqual(edited);
    expect(await repoTags().listByRepo(2)).toEqual([]);
    expect(await testDb().undoLog.count()).toBe(0);
    expect(await testDb().undoItems.count()).toBe(0);
  });

  it('undoes an entry once', async () => {
    const entry = await tagRepos([1]);
    const log = createUndoLog(testDb(), deps);

    expect((await log.undo(entry)).success).toBe(true);
    expect((await log.undo(entry)).success).toBe(false);
    expect(await log.inspect(entry)).toEqual({
      success: false,
      error: { code: 'gone', messageKey: 'errors.bulk.undoGone' },
    });
  });

  it('undoes an older entry while a newer one stays', async () => {
    const first = await tagRepos([1]);
    deps.clock.advance(1000);
    const second = await tagRepos([2]);

    expect((await createUndoLog(testDb(), deps).undo(first)).success).toBe(true);

    expect((await testDb().undoLog.toArray()).map((item) => item.id)).toEqual([second]);
    expect((await repoTags().listLive()).map((record) => record.repoId)).toEqual([2]);
    expect((await itemsOf(testDb(), second)).length).toBe(1);
  });

  it('leaves the undo of an unstar to the unstar runner: it stars again on GitHub', async () => {
    const entry = await unstarEntry();

    const undone = await createUndoLog(testDb(), deps).undo(entry);
    const report = await createUndoLog(testDb(), deps).inspect(entry);

    expect(undone.success ? null : undone.error.code).toBe('needs-github');
    expect(await testDb().undoLog.count()).toBe(1);
    expect(report).toMatchObject({
      success: true,
      data: { needsGitHub: true, undoable: 1, stale: [] },
    });
  });
});

describe('undo schemas', () => {
  const header = {
    id: 'undo-1',
    createdAt: '2026-11-03T10:00:00.000Z',
    label: { action: 'addTag', count: 1, name: 'React', target: null },
  };
  const item = {
    entryId: 'undo-1',
    seq: 0,
    repoId: 1,
    patches: [
      {
        table: 'repoTags',
        key: [1, 'tag-1'],
        before: null,
        after: { updatedAt: '2026-11-03T10:00:00.000Z', deviceId: 'device-1' },
      },
    ],
    restar: null,
  };
  const patch = item.patches[0];

  it('accepts a header and an item of known patches', () => {
    expect(undoEntrySchema.safeParse(header).success).toBe(true);
    expect(undoItemSchema.safeParse(item).success).toBe(true);
    expect(undoItemSchema.safeParse({ ...item, repoId: null }).success).toBe(true);
  });

  it('refuses an unknown action in a header', () => {
    expect(
      undoEntrySchema.safeParse({ ...header, label: { ...header.label, action: 'explode' } })
        .success,
    ).toBe(false);
  });

  it.each([
    ['an unknown table', { patches: [{ ...patch, table: 'notes' }] }],
    ['a key of the wrong shape', { patches: [{ ...patch, key: 'tag-1' }] }],
    [
      'a before record that its store would refuse',
      { patches: [{ ...patch, before: { repoId: 1, tagId: 'tag-1', origin: 'magic' } }] },
    ],
    ['a negative position', { seq: -1 }],
  ])('refuses an item with %s', (_label, change) => {
    expect(undoItemSchema.safeParse({ ...item, ...change }).success).toBe(false);
  });
});
