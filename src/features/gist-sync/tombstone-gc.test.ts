// T8.08 (PRD 3.7): tombstones are dropped after 90 days, and only when every device the gist
// knows has synced after the deletion, so no device can still hold the live version and bring it
// back. The merge runs the cleanup before its rules, so a tagging left without its tag goes too.
import { describe, expect, it } from 'vitest';
import { T0, at, data, meta, note, tag, tagging } from '../../../tests/support/sync-data';
import { mergeSyncData } from './merge';
import { EMPTY_SYNC_DATA } from './sync-data';
import { TOMBSTONE_TTL_MS, collectTombstones } from './tombstone-gc';

const DAY = 24 * 60 * 60_000;
const NOW = T0 + 100 * DAY;
/** Minutes after T0 of a deletion 95 days before NOW. */
const OLD = (5 * DAY) / 60_000;
const RECENT = (20 * DAY) / 60_000;

describe('collectTombstones', () => {
  it('keeps the tombstones for 90 days', () => {
    expect(TOMBSTONE_TTL_MS).toBe(90 * DAY);
  });

  it('drops an old tombstone once every known device synced after the deletion', () => {
    const input = data({
      notes: [note(1, '', meta(OLD, 'device-a', true)), note(2, 'live', meta(0))],
      devices: {
        'device-a': { lastSyncedAt: at(OLD + 1) },
        'device-b': { lastSyncedAt: at(OLD + 60) },
      },
    });

    expect(collectTombstones(input, NOW).notes.map((n) => n.repoId)).toEqual([2]);
  });

  it('keeps it while one known device last synced before the deletion', () => {
    const input = data({
      notes: [note(1, '', meta(OLD, 'device-a', true))],
      devices: {
        'device-a': { lastSyncedAt: at(OLD + 1) },
        'device-b': { lastSyncedAt: at(OLD - 1) },
      },
    });

    expect(collectTombstones(input, NOW).notes).toHaveLength(1);
  });

  it('keeps a tombstone younger than 90 days, and keeps everything without known devices', () => {
    const recent = data({
      notes: [note(1, '', meta(RECENT, 'device-a', true))],
      devices: { 'device-a': { lastSyncedAt: new Date(NOW).toISOString() } },
    });
    const unknown = data({ notes: [note(1, '', meta(OLD, 'device-a', true))] });

    expect(collectTombstones(recent, NOW).notes).toHaveLength(1);
    expect(collectTombstones(unknown, NOW).notes).toHaveLength(1);
  });

  it('runs in the merge, which also drops the taggings of a dropped tag', () => {
    const devices = { 'device-a': { lastSyncedAt: at(OLD + 1) } };
    const input = data({
      tags: [tag('t1', 'Old', meta(OLD, 'device-a', true))],
      repoTags: [tagging(1, 't1', meta(OLD, 'device-a', true))],
      devices,
    });

    const result = mergeSyncData(input, EMPTY_SYNC_DATA, { collectAt: NOW });

    expect(result.data.tags).toEqual([]);
    expect(result.data.repoTags).toEqual([]);
    expect(result.removed.tags).toEqual(['t1']);
    expect(result.removed.repoTags).toEqual(['1:t1']);
  });
});
