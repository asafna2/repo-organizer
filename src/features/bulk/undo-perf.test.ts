import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { itemsOf, planFor } from '../../../tests/support/bulk';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createTagStore } from '@/features/tags/tag-store';
import { userStoreContext } from '@/shared/db/user-store';
import { applyBulkPlan } from './bulk-apply';
import { recordUnstar } from './unstar-local';
import { createUndoLog } from './undo-log';

// Review M4: the cost at 10,000 repositories. An entry is a header and one row per item, so an
// unstar success appends one small row instead of writing the whole entry again, and an undo
// reads and writes each table in bulk. The budget is loose on purpose: the suite runs next to
// other work, and the old cost (one awaited read and write per record, the entry rewritten on
// every success) was quadratic, not a few percent slower.

const testDb = setupTestDb();

const REPOS = 10_000;
/** Each of apply, inspect and undo of 10,000 patches stays under this on fake-indexeddb. */
const BUDGET_MS = 20_000;

async function timed<T>(
  run: () => Promise<T>,
): Promise<{ readonly value: T; readonly ms: number }> {
  const start = performance.now();
  const value = await run();
  return { value, ms: performance.now() - start };
}

describe('undo at 10,000 repositories (review M4)', () => {
  it('applies, inspects and undoes a tag on 10,000 repositories within the budget', async () => {
    const deps = testStoreDeps(testDb());
    const ids = Array.from({ length: REPOS }, (_, index) => index + 1);
    await testDb().repos.bulkPut(
      ids.map((id) => sampleRepo({ id, nodeId: null, fullName: `example-org/r-${String(id)}` })),
    );
    const tag = await createTagStore(testDb(), deps).create('Bulk');
    const tagId = tag.success ? tag.data.id : '';
    const plan = await planFor(testDb(), { kind: 'addTag', tag: { id: tagId } }, ids);

    const applied = await timed(() => applyBulkPlan(testDb(), plan, deps));
    const entryId = applied.value.success ? (applied.value.data.entryId ?? '') : '';
    const log = createUndoLog(testDb(), deps);
    const inspected = await timed(() => log.inspect(entryId));
    const undone = await timed(() => log.undo(entryId));

    expect(inspected.value.success && inspected.value.data.undoable).toBe(REPOS);
    expect(undone.value.success && undone.value.data.restored).toBe(REPOS);
    expect([applied.ms, inspected.ms, undone.ms].every((ms) => ms < BUDGET_MS)).toBe(true);
    expect(await testDb().undoItems.count()).toBe(0);
  }, 120_000);

  it('appends an unstar success as one row: the header written never grows', async () => {
    const deps = testStoreDeps(testDb());
    const ids = Array.from({ length: 200 }, (_, index) => index + 1);
    await testDb().repos.bulkPut(
      ids.map((id) => sampleRepo({ id, nodeId: null, fullName: `example-org/r-${String(id)}` })),
    );
    const ctx = userStoreContext(testDb(), deps);
    const headerWrites = vi.spyOn(testDb().undoLog, 'put');

    let entryId: string | null = null;
    for (const id of ids) {
      const item = { repoId: id, fullName: `example-org/r-${String(id)}` };
      const recorded = await recordUnstar(ctx, deps.clock, entryId, item, true);
      entryId = recorded.success ? recorded.data.entryId : null;
    }

    const sizes = headerWrites.mock.calls.map(([header]) => JSON.stringify(header).length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(10);
    const items = await itemsOf(testDb(), entryId ?? '');
    expect(items.map((item) => item.seq)).toEqual(ids.map((_, index) => index));
    expect(items.every((item) => item.patches.length === 2 && item.restar !== null)).toBe(true);
    expect((await testDb().undoLog.get(entryId ?? ''))?.label.count).toBe(200);
  }, 60_000);
});
