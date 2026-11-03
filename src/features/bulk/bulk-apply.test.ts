import { beforeEach, describe, expect, it } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { itemsOf, liveState, planFor } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { TEST_DEVICE, testStoreDeps, type TestStoreDeps } from '../../../tests/support/user-data';
import { createFolderItemStore } from '@/features/folders/folder-item-store';
import { createFollowUpStore } from '@/features/follow-ups/follow-up-store';
import { createSavedStore } from '@/features/saved/saved-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import { applyBulkPlan } from './bulk-apply';
import type { SyncMeta } from '@/shared/db/types';
import type { RecordPatch, UserRecordPatch } from '@/shared/db/undo-types';
import type { BulkPlan } from './bulk-types';
import { createUndoLog } from './undo-log';

// T6.05: the apply writes a plan in ONE transaction and records its inverse in the undo log in
// the same transaction; undo then gives back the same live state (tests/support/bulk.ts). Each
// change is checked again inside the transaction, so a plan that went stale changes nothing twice.

const testDb = setupTestDb();
let deps: TestStoreDeps;

const DUE = Date.parse('2026-11-10T07:00:00.000Z');
const GONE_AT = '2026-10-01T08:00:00.000Z';
const UNSOURCED = { starred: false, owned: false } as const;

function stores() {
  const db = testDb();
  return {
    tags: createTagStore(db, deps),
    repoTags: createRepoTagStore(db, deps),
    folderItems: createFolderItemStore(db, deps),
    followUps: createFollowUpStore(db, { ...deps, clock: deps.clock }),
    saved: createSavedStore(db, deps),
  };
}

async function seedRepos(): Promise<void> {
  await testDb().repos.bulkPut([
    ...[1, 2, 3, 4].map((id) =>
      sampleRepo({ id, nodeId: `R_${String(id)}`, fullName: `example-org/repo-${String(id)}` }),
    ),
    sampleRepo({
      id: 5,
      nodeId: 'R_5',
      fullName: 'example-org/repo-5',
      sources: UNSOURCED,
      starredAt: null,
      status: 'gone',
      goneAt: GONE_AT,
    }),
    sampleRepo({
      id: 6,
      nodeId: 'R_6',
      fullName: 'example-org/repo-6',
      sources: UNSOURCED,
      starredAt: null,
    }),
  ]);
}

async function tagId(name: string): Promise<string> {
  const created = await stores().tags.create(name);
  if (!created.success) {
    throw new Error('Expected a tag.');
  }
  return created.data.id;
}

async function apply(plan: BulkPlan) {
  const result = await applyBulkPlan(testDb(), plan, deps);
  if (!result.success) {
    throw new Error(`Expected an apply, got ${result.error.code}.`);
  }
  return result.data;
}

/** The record a user patch is about, as it is now. */
function recordOf(patch: UserRecordPatch): Promise<SyncMeta | undefined> {
  const db = testDb();
  switch (patch.table) {
    case 'tags':
      return db.tags.get(patch.key);
    case 'repoTags':
      return db.repoTags.get([patch.key[0], patch.key[1]]);
    case 'folderItems':
      return db.folderItems.get([patch.key[0], patch.key[1]]);
    case 'followUps':
      return db.followUps.get(patch.key);
    case 'savedRepos':
      return db.savedRepos.get(patch.key);
  }
}

/**
 * Every record the undo wrote carries a stamp of this device after the one the action left, so
 * last-write-wins (P8) sees the undo as the newest edit (review: test quality).
 */
async function expectNewerStamps(patches: readonly RecordPatch[]): Promise<void> {
  for (const patch of patches) {
    if (patch.table !== 'repos') {
      const record = await recordOf(patch);
      expect(record?.deviceId).toBe(TEST_DEVICE);
      expect(Date.parse(record?.updatedAt ?? '')).toBeGreaterThan(
        Date.parse(patch.after.updatedAt),
      );
    }
  }
}

/** Applies the plan, undoes it, and checks the live state is the one before the apply. */
async function roundTrip(plan: BulkPlan): Promise<void> {
  const before = await liveState(testDb());
  const applied = await apply(plan);
  expect(applied.entryId).not.toBeNull();
  expect(await liveState(testDb())).not.toEqual(before);
  const items = await itemsOf(testDb(), applied.entryId ?? '');

  deps.clock.advance(60_000);
  const undone = await createUndoLog(testDb(), deps).undo(applied.entryId ?? '');

  expect(undone.success && undone.data.stale).toEqual([]);
  expect(undone.success && undone.data.restored).toBeGreaterThan(0);
  expect(await liveState(testDb())).toEqual(before);
  await expectNewerStamps(items.flatMap((item) => item.patches));
}

beforeEach(async () => {
  deps = testStoreDeps(testDb());
  await seedRepos();
});

describe('applyBulkPlan: tags', () => {
  it('adds a tag where it is missing and records one entry with the inverse', async () => {
    const react = await tagId('React');
    await stores().repoTags.add(1, react);
    await stores().repoTags.add(2, react, 'suggested');
    await stores().repoTags.remove(2, react);
    const plan = await planFor(testDb(), { kind: 'addTag', tag: { id: react } }, [1, 2, 3]);

    const applied = await apply(plan);

    expect(applied.changed).toBe(2);
    expect((await stores().repoTags.listLive()).map((record) => record.repoId)).toEqual([1, 2, 3]);
    const [entry] = await testDb().undoLog.toArray();
    expect(entry?.id).toBe(applied.entryId);
    expect(entry?.label).toEqual({ action: 'addTag', count: 2, name: 'React', target: null });
    const items = await itemsOf(testDb(), applied.entryId ?? '');
    expect(items.map((item) => [item.seq, item.repoId, item.restar])).toEqual([
      [0, 2, null],
      [1, 3, null],
    ]);
    expect(items.flatMap((item) => item.patches.map((patch) => [patch.table, patch.key]))).toEqual([
      ['repoTags', [2, react]],
      ['repoTags', [3, react]],
    ]);
  });

  it('undoes an added tag: the old tombstone comes back, with a newer stamp', async () => {
    const react = await tagId('React');
    await stores().repoTags.add(2, react, 'suggested');
    await stores().repoTags.remove(2, react);

    await roundTrip(await planFor(testDb(), { kind: 'addTag', tag: { id: react } }, [2, 3]));

    const record = await testDb().repoTags.get([2, react]);
    expect(record?.origin).toBe('suggested');
    expect(record?.deletedAt).not.toBeNull();
    expect(Date.parse(record?.updatedAt ?? '')).toBeGreaterThanOrEqual(deps.clock.now());
    expect((await testDb().repoTags.get([3, react]))?.deletedAt).not.toBeNull();
  });

  it('round-trips a tag created by name, and a deleted tag revived by its name', async () => {
    await roundTrip(await planFor(testDb(), { kind: 'addTag', tag: { name: 'Fresh' } }, [1, 2]));
    expect(await stores().tags.list()).toEqual([]);

    const old = await tagId('Old');
    await stores().tags.remove(old);
    await roundTrip(await planFor(testDb(), { kind: 'addTag', tag: { name: 'old' } }, [3]));
    const revived = await testDb().tags.get(old);
    expect(revived?.name).toBe('Old');
    expect(revived?.deletedAt).not.toBeNull();
  });

  it('round-trips a removed tag, origin included', async () => {
    const react = await tagId('React');
    await stores().repoTags.add(1, react, 'suggested');
    await stores().repoTags.add(2, react);

    await roundTrip(await planFor(testDb(), { kind: 'removeTag', tagId: react }, [1, 2, 3]));
    expect(await testDb().repoTags.get([1, react])).toMatchObject({ origin: 'suggested' });
  });

  it('round-trips accepted auto-tag suggestions as one entry', async () => {
    const react = await tagId('React');
    const plan = await planFor(
      testDb(),
      {
        kind: 'autoTag',
        assignments: [
          { tag: { id: react }, repoIds: [1, 2] },
          { tag: { name: 'cli' }, repoIds: [2, 3] },
        ],
      },
      [1, 2, 3],
    );

    await roundTrip(plan);
    const applied = await apply(plan);
    expect(await testDb().undoLog.count()).toBe(1);
    expect(applied.changed).toBe(3);
    expect(await testDb().repoTags.get([2, react])).toMatchObject({ origin: 'suggested' });
  });
});

describe('applyBulkPlan: folders and follow-up dates', () => {
  it('round-trips adding to and removing from a folder', async () => {
    await testDb().folders.put(folderFixture('folder-1', { name: 'Research' }));
    await stores().folderItems.add('folder-1', 1);

    await roundTrip(await planFor(testDb(), { kind: 'addFolder', folderId: 'folder-1' }, [1, 2]));
    await roundTrip(
      await planFor(testDb(), { kind: 'removeFolder', folderId: 'folder-1' }, [1, 2]),
    );
  });

  it('round-trips a follow-up date over none, another open one and a done one', async () => {
    const open = await stores().followUps.set(2, {
      dueAt: DUE + 86_400_000,
      reason: 'check the release',
    });
    // Phase 5: a reminder is marked for the fire time it was shown for.
    const nextFireAt = open.success ? open.data.nextFireAt : null;
    expect(nextFireAt).not.toBeNull();
    await stores().followUps.markNotified(
      nextFireAt === null ? [] : [{ repoId: 2, nextFireAt }],
      DUE - 1000,
    );
    await stores().followUps.set(3, { dueAt: DUE });
    await stores().followUps.complete(3);
    const plan = await planFor(
      testDb(),
      { kind: 'setFollowUp', dueAt: DUE, reason: 'triage' },
      [1, 2, 3],
    );

    await roundTrip(plan);
    expect(await stores().followUps.get(2)).toMatchObject({
      reason: 'check the release',
      lastNotifiedAt: new Date(DUE - 1000).toISOString(),
    });
  });

  it('round-trips clearing follow-up dates', async () => {
    await stores().followUps.set(1, { dueAt: DUE, reason: 'later' });

    await roundTrip(await planFor(testDb(), { kind: 'clearFollowUp' }, [1, 2]));
  });
});

describe('applyBulkPlan: saved in the extension (FR-19)', () => {
  it('saves a gone repository and brings its row back; the undo restores both', async () => {
    const plan = await planFor(testDb(), { kind: 'save' }, [1, 5]);

    await roundTrip(plan);
    const applied = await apply(plan);

    expect(applied.changed).toBe(1);
    expect(await stores().saved.get(5)).toMatchObject({
      fullName: 'example-org/repo-5',
      nodeId: 'R_5',
    });
    expect(await testDb().repos.get(5)).toMatchObject({ status: 'active', goneAt: null });
    expect(await stores().saved.get(1)).toBeNull();
  });

  it('unsaves a repository, which leaves the library, and the undo brings it back', async () => {
    await stores().saved.save({ repoId: 6, nodeId: 'R_6', fullName: 'example-org/repo-6' });
    const plan = await planFor(testDb(), { kind: 'unsave' }, [6]);

    await roundTrip(plan);
    await apply(plan);
    expect(await stores().saved.get(6)).toBeNull();
    expect(await testDb().repos.get(6)).toMatchObject({ status: 'gone' });
  });
});

describe('applyBulkPlan: one transaction', () => {
  it('writes nothing, and no entry, when one change cannot be written', async () => {
    const react = await tagId('React');
    const plan = await planFor(testDb(), { kind: 'addTag', tag: { id: react } }, [1, 2]);
    const broken: BulkPlan = {
      ...plan,
      steps: plan.steps.map((step) => ({
        ...step,
        changes: [...step.changes, { repoId: -1, fullName: 'example-org/broken' }],
      })),
    };
    const before = await liveState(testDb());

    const result = await applyBulkPlan(testDb(), broken, deps);

    expect(result).toEqual({
      success: false,
      error: { code: 'invalid', messageKey: 'errors.userData.invalid' },
    });
    expect(await liveState(testDb())).toEqual(before);
  });

  it('records no entry when a stale plan finds everything done already', async () => {
    const react = await tagId('React');
    const plan = await planFor(testDb(), { kind: 'addTag', tag: { id: react } }, [1]);
    await stores().repoTags.add(1, react);

    expect(await apply(plan)).toEqual({ entryId: null, changed: 0 });
    expect(await testDb().undoLog.count()).toBe(0);
  });

  it('refuses a plan whose tag or folder was deleted since, and writes nothing', async () => {
    const react = await tagId('React');
    await testDb().folders.put(folderFixture('folder-1'));
    const tagPlan = await planFor(testDb(), { kind: 'addTag', tag: { id: react } }, [1]);
    const folderPlan = await planFor(testDb(), { kind: 'addFolder', folderId: 'folder-1' }, [1]);
    await stores().tags.remove(react);
    await testDb().folders.put(
      folderFixture('folder-1', { deletedAt: '2026-11-02T10:00:00.000Z' }),
    );

    const tagResult = await applyBulkPlan(testDb(), tagPlan, deps);
    const folderResult = await applyBulkPlan(testDb(), folderPlan, deps);

    expect(tagResult.success ? null : tagResult.error.code).toBe('tag-not-found');
    expect(folderResult.success ? null : folderResult.error.code).toBe('folder-not-found');
    expect(await testDb().repoTags.count()).toBe(0);
    expect(await testDb().folderItems.count()).toBe(0);
  });

  it('leaves an unstar to the unstar runner: it goes to GitHub', async () => {
    const plan = await planFor(testDb(), { kind: 'unstar', keepSaved: true }, [1]);

    const result = await applyBulkPlan(testDb(), plan, deps);

    expect(result.success ? null : result.error.code).toBe('needs-github');
    expect(await testDb().undoLog.count()).toBe(0);
  });
});
