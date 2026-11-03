import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { manualClock } from '@/shared/time/clock';
import {
  compareSyncMeta,
  createSyncMetaSource,
  isLive,
  liveMeta,
  tombstoneMeta,
} from './sync-meta';

const testDb = setupTestDb();
const NOW = Date.parse('2026-11-03T10:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('createSyncMetaSource', () => {
  it('stamps writes with this device and a time that keeps increasing', async () => {
    const clock = manualClock(NOW);
    const source = createSyncMetaSource(testDb(), { clock, newId: () => 'device-1' });

    const first = await source.forWrite();
    const one = first.stamp();
    clock.set(NOW - 60_000);
    const second = await source.forWrite();
    const two = second.stamp();

    expect(first.deviceId).toBe('device-1');
    expect(second.deviceId).toBe('device-1');
    expect([one, two]).toEqual([iso(NOW), iso(NOW + 1)]);
  });

  it('reads the device id from the database only once', async () => {
    let made = 0;
    const source = createSyncMetaSource(testDb(), {
      clock: manualClock(NOW),
      newId: () => {
        made += 1;
        return 'device-1';
      },
    });
    await source.forWrite();
    await testDb().meta.put({ key: 'deviceId', value: 'changed-elsewhere' });

    expect((await source.forWrite()).deviceId).toBe('device-1');
    expect(made).toBe(1);
  });
});

describe('liveMeta and tombstoneMeta', () => {
  const write = { deviceId: 'device-2', stamp: (previous?: string | null) => previous ?? 'now' };

  it('makes the meta of a new record', () => {
    expect(liveMeta(write)).toEqual({ updatedAt: 'now', deletedAt: null, deviceId: 'device-2' });
  });

  it('stamps after the record it replaces, and revives a tombstone', () => {
    const previous = { updatedAt: 'then', deletedAt: 'then', deviceId: 'device-1' };

    expect(liveMeta(write, previous)).toEqual({
      updatedAt: 'then',
      deletedAt: null,
      deviceId: 'device-2',
    });
  });

  it('makes a tombstone deleted at its own stamp', () => {
    const previous = { updatedAt: 'then', deletedAt: null, deviceId: 'device-1' };

    expect(tombstoneMeta(write, previous)).toEqual({
      updatedAt: 'then',
      deletedAt: 'then',
      deviceId: 'device-2',
    });
  });

  it('tells live records from tombstones', () => {
    expect(isLive({ deletedAt: null })).toBe(true);
    expect(isLive({ deletedAt: '2026-11-03T10:00:00.000Z' })).toBe(false);
  });
});

describe('compareSyncMeta (PRD 3.7, last write wins)', () => {
  const at = (updatedAt: string, deviceId = 'device-a') => ({ updatedAt, deviceId });

  it('orders by the update instant, then by device id', () => {
    expect(compareSyncMeta(at('2026-11-03T10:00:00.001Z'), at('2026-11-03T10:00:00Z'))).toBe(1);
    expect(compareSyncMeta(at('2026-11-03T10:00:00Z'), at('2026-11-03T10:00:00.500Z'))).toBe(-1);
    expect(
      compareSyncMeta(at('2026-11-03T10:00:00Z', 'device-b'), at('2026-11-03T10:00:00.000Z')),
    ).toBe(1);
    expect(
      compareSyncMeta(at('2026-11-03T10:00:00Z'), at('2026-11-03T10:00:00Z', 'device-b')),
    ).toBe(-1);
    expect(compareSyncMeta(at('2026-11-03T10:00:00Z'), at('2026-11-03T10:00:00.000Z'))).toBe(0);
  });
});
