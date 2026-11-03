import { beforeEach, describe, expect, it } from 'vitest';
import { planFor } from '../../../tests/support/bulk';
import { seedViews } from '../../../tests/support/bulk-ui';
import { createStarRunHarness } from '../../../tests/support/star-run';
import { uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { ok } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { restarNames } from './bulk-runs';
import { recordUnrecorded } from './unstar-retry';
import { runUnstar, type RestarReport, type UnstarReport } from './unstar-runner';

// Phase 6 UI review M2: a repository a run changed on GitHub but could not record here (the
// local transaction failed) can be recorded afterwards from the report. For a keep-as-saved
// unstar that saves it in the extension, so the next sync does not take it out of the library,
// and puts it under Undo; for the undo of an unstar it writes the local state back and takes it
// out of the entry, as the run would have.

const db = getDb();
const deps = { meta: uiSyncMeta(db) };
const NAMES = new Map([
  [1, 'example-user/repo-1'],
  [2, 'example-user/repo-2'],
]);

const UNSTAR: UnstarReport = {
  entryId: null,
  done: [],
  unrecorded: [],
  notStarred: [],
  failed: [],
  notAttempted: [],
  stoppedBy: null,
  cancelled: false,
};

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe('restarNames', () => {
  it('names the repositories an unstar entry stars again, for the undo report', async () => {
    const label = { action: 'unstar' as const, count: 2, name: null, target: null };
    await db.undoLog.put({ id: 'entry-1', createdAt: new Date().toISOString(), label });
    await db.undoItems.bulkPut(
      [1, 2].map((repoId, seq) => ({
        entryId: 'entry-1',
        seq,
        repoId,
        patches: [],
        restar: { repoId, fullName: NAMES.get(repoId) ?? '' },
      })),
    );

    expect(await restarNames(db, 'entry-1')).toEqual(NAMES);
    expect(await restarNames(db, 'entry-gone')).toEqual(new Map());
  });
});

describe('recordUnrecorded', () => {
  it('saves the repositories of a keep-as-saved unstar in the extension, under Undo', async () => {
    await seedViews(db, 2);
    const stopped = {
      ...UNSTAR,
      unrecorded: [1],
      notAttempted: [2],
      stoppedBy: { messageKey: 'errors.userData.storage' as const },
    };

    const recorded = await recordUnrecorded(
      db,
      deps,
      { mode: 'unstar', entryId: null, keepSaved: true, names: NAMES },
      ok(stopped),
    );

    expect(recorded.error).toBeNull();
    const report = recorded.result.success ? (recorded.result.data as UnstarReport) : null;
    expect(report).toMatchObject({ done: [1], unrecorded: [], notAttempted: [2] });
    expect(report?.entryId).not.toBeNull();
    const saved = (await db.savedRepos.toArray()).filter(isLive).map((row) => row.repoId);
    expect(saved).toEqual([1]);
    expect((await db.repos.get(1))?.sources.starred).toBe(false);
    const items = await db.undoItems
      .where('entryId')
      .equals(report?.entryId ?? '')
      .toArray();
    expect(items.map((item) => item.restar?.repoId)).toEqual([1]);
  });

  it('writes back what the undo of an unstar starred again, and takes it out of the entry', async () => {
    await seedViews(db, 1);
    const harness = createStarRunHarness();
    const plan = await planFor(db, { kind: 'unstar', keepSaved: true }, [1]);
    const unstarred = await runUnstar(db, plan, {
      ...deps,
      client: harness.github.rest,
      canWriteStars: true,
      wait: () => Promise.resolve(),
    });
    const entryId = unstarred.success ? unstarred.data.entryId : null;
    const restar: RestarReport = {
      restarred: [],
      unrecorded: [1],
      failed: [],
      stale: [],
      notAttempted: [],
      stoppedBy: { messageKey: 'errors.userData.storage' },
      cancelled: false,
    };

    const recorded = await recordUnrecorded(
      db,
      deps,
      { mode: 'restar', entryId, keepSaved: true, names: NAMES },
      ok(restar),
    );

    expect(recorded.error).toBeNull();
    expect(recorded.result.success ? recorded.result.data : null).toMatchObject({
      restarred: [1],
      unrecorded: [],
    });
    expect((await db.repos.get(1))?.sources.starred).toBe(true);
    expect((await db.savedRepos.toArray()).filter(isLive)).toEqual([]);
    expect(await db.undoLog.get(entryId ?? '')).toBeUndefined();
  });
});
