import { describe, expect, it, vi } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { createNoteStore } from '@/features/notes/note-store';
import { getDb } from '@/shared/db/db';
import { userStoreContext } from '@/shared/db/user-store';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import { createSyncMetaSource, getSyncMeta, stampedTransaction } from './sync-meta';

// Review M4, PRD 3.3: stamps are monotonic per device, not only per stamper. Each write reads the
// device's high-water mark (`meta.lastStamp`) and advances it in its own transaction, so two
// contexts (the dashboard and the background) and a restarted worker stay after every stamp this
// device gave, even after the clock steps back. Review L8: a failed device id load is retried.
const testDb = setupTestDb();
const NOW = Date.parse('2026-11-03T10:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();

function source(clockAt: number) {
  const clock = manualClock(clockAt);
  return { clock, meta: createSyncMetaSource(testDb(), { clock, newId: () => 'device-1' }) };
}

function stampOnce(meta: ReturnType<typeof source>['meta']): Promise<string> {
  return stampedTransaction(testDb(), meta, [testDb().notes], (write) =>
    Promise.resolve(write.stamp()),
  );
}

describe('the stamp high-water mark of the device (review M4)', () => {
  it('keeps two sources on one database after each other when the clock steps back', async () => {
    const dashboard = source(NOW);
    const background = source(NOW);

    const first = await stampOnce(dashboard.meta);
    background.clock.set(NOW - 60_000);
    const second = await stampOnce(background.meta);
    dashboard.clock.set(NOW - 120_000);
    const third = await stampOnce(dashboard.meta);

    expect([first, second, third]).toEqual([iso(NOW), iso(NOW + 1), iso(NOW + 2)]);
  });

  it('stays after the last stamp of the device when a restarted context finds the clock behind', async () => {
    const before = source(NOW);
    await stampOnce(before.meta);
    await stampOnce(before.meta);

    const restarted = source(NOW - 3_600_000);

    expect(await stampOnce(restarted.meta)).toBe(iso(NOW + 2));
    expect(await testDb().meta.get('lastStamp')).toEqual({ key: 'lastStamp', value: iso(NOW + 2) });
  });

  it('advances the mark in the write transaction, so a failed write leaves it as it was', async () => {
    const { meta } = source(NOW);
    await stampOnce(meta);

    const failed = stampedTransaction(testDb(), meta, [testDb().notes], (write) => {
      write.stamp();
      return Promise.reject(new Error('quota'));
    });

    await expect(failed).rejects.toThrow('quota');
    expect(await testDb().meta.get('lastStamp')).toEqual({ key: 'lastStamp', value: iso(NOW) });
  });

  it('advances the mark with every store write', async () => {
    const { clock, meta } = source(NOW);
    const notes = createNoteStore(testDb(), { meta });
    await notes.save(1, 'first');
    clock.set(NOW - 60_000);

    const second = await notes.save(2, 'second');

    expect(second).toMatchObject({ success: true, data: { updatedAt: iso(NOW + 1) } });
    expect(await testDb().meta.get('lastStamp')).toEqual({ key: 'lastStamp', value: iso(NOW + 1) });
  });

  it('ignores a stored mark more than a day ahead of the clock, with a warning', async () => {
    await testDb().meta.put({ key: 'lastStamp', value: '2999-01-01T00:00:00.000Z' });
    const logger = createLogger({ dev: false });
    const clock = manualClock(NOW);
    const meta = createSyncMetaSource(testDb(), { clock, newId: () => 'device-1', logger });

    expect(await stampOnce(meta)).toBe(iso(NOW));
    expect(logger.entries().map((entry) => entry.level)).toEqual(['warn']);
  });
});

describe('the sync meta source of a context (review M4, L8)', () => {
  it('is one source per context, which stores on the shared database use by default', () => {
    expect(getSyncMeta()).toBe(getSyncMeta());
    expect(userStoreContext(getDb()).meta).toBe(getSyncMeta());
    expect(userStoreContext(testDb()).meta).not.toBe(getSyncMeta());
  });

  it('loads the device id again after a failed load instead of keeping the failure', async () => {
    const { meta } = source(NOW);
    vi.spyOn(testDb(), 'transaction').mockRejectedValueOnce(new Error('disk'));

    await expect(meta.forWrite()).rejects.toThrow('disk');

    expect((await meta.forWrite()).deviceId).toBe('device-1');
  });
});
