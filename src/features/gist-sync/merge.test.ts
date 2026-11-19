// T8.04 (PRD 3.7, R7): the merge of two sync states is a pure function. Last write wins per
// record by `(updatedAt, deviceId)`, a tombstone takes part like any update, sets are records
// with a tombstone each, and the same tag name made on two devices keeps the smallest id. The
// property tests run seeded random states: the merge is commutative, a merged state is a fixed
// point (merging it with itself or with either input changes nothing), and no rule ever needs a
// clock or this device's id.
import { describe, expect, it } from 'vitest';
import { randomSyncData, seeded } from '../../../tests/support/sync-data-gen';
import {
  at,
  batch,
  data,
  followUp,
  meta,
  note,
  saved,
  tag,
  tagging,
} from '../../../tests/support/sync-data';
import { mergeSyncData } from './merge';
import { EMPTY_SYNC_DATA } from './sync-data';

const RUNS = 300;

describe('last write wins per record', () => {
  it('keeps the newer version of each record, and the higher device id on a tie', () => {
    const a = data({
      notes: [note(1, 'old', meta(1, 'device-a')), note(2, 'tie a', meta(3, 'device-a'))],
    });
    const b = data({
      notes: [note(1, 'new', meta(2, 'device-b')), note(2, 'tie b', meta(3, 'device-b'))],
    });

    const merged = mergeSyncData(a, b).data;

    expect(merged.notes.map((n) => n.body)).toEqual(['new', 'tie b']);
  });

  it('lets a newer tombstone win over an update, and a newer update revive a tombstone', () => {
    const a = data({
      followUps: [followUp(1, meta(5, 'device-a', true)), followUp(2, meta(1, 'device-a', true))],
    });
    const b = data({ followUps: [followUp(1, meta(4, 'device-b')), followUp(2, meta(2))] });

    const merged = mergeSyncData(a, b).data;

    expect(merged.followUps.map((f) => [f.repoId, f.deletedAt !== null])).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it('merges a tag added on one device with its removal on the other, per tagging', () => {
    const a = data({
      tags: [tag('t1', 'React')],
      repoTags: [tagging(1, 't1', meta(1)), tagging(2, 't1', meta(5, 'device-a', true))],
    });
    const b = data({
      tags: [tag('t1', 'React')],
      repoTags: [tagging(1, 't1', meta(2, 'device-b', true)), tagging(2, 't1', meta(3))],
    });

    const merged = mergeSyncData(a, b).data;

    expect(merged.repoTags.map((t) => [t.repoId, t.deletedAt !== null])).toEqual([
      [1, true],
      [2, true],
    ]);
  });

  it('keeps the newest lastSyncedAt of every device', () => {
    const a = data({ devices: { 'device-a': { lastSyncedAt: at(5) } } });
    const b = data({
      devices: { 'device-a': { lastSyncedAt: at(3) }, 'device-b': { lastSyncedAt: at(4) } },
    });

    expect(mergeSyncData(a, b).data.devices).toEqual({
      'device-a': { lastSyncedAt: at(5) },
      'device-b': { lastSyncedAt: at(4) },
    });
  });
});

describe('the same tag name on two devices (PRD 3.7)', () => {
  it('keeps the smallest id, moves the taggings to it and drops the other tag', () => {
    const a = data({ tags: [tag('t2', 'React', meta(1))], repoTags: [tagging(7, 't2', meta(1))] });
    const b = data({
      tags: [tag('t1', 'react', meta(2, 'device-b'))],
      repoTags: [tagging(8, 't1', meta(2, 'device-b'))],
    });

    const result = mergeSyncData(a, b);

    const live = (records: readonly { readonly deletedAt: string | null }[]) =>
      records.map((record) => record.deletedAt === null);
    expect(result.data.tags.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(live(result.data.tags)).toEqual([true, false]);
    expect(result.data.repoTags.map((t) => `${String(t.repoId)}:${t.tagId}`)).toEqual([
      '7:t1',
      '7:t2',
      '8:t1',
    ]);
    expect(live(result.data.repoTags)).toEqual([true, false, true]);
    expect(result.derived.tags).toEqual(['t2']);
    expect(result.derived.repoTags).toEqual(['7:t1', '7:t2']);
    expect(Object.values(result.removed).flat()).toEqual([]);
  });

  it('keeps a live tag over a smaller deleted one of the same name', () => {
    const a = data({ tags: [tag('t1', 'React', meta(3, 'device-a', true))] });
    const b = data({ tags: [tag('t2', 'React', meta(1, 'device-b'))] });

    const merged = mergeSyncData(a, b).data;

    expect(merged.tags.map((t) => [t.id, t.deletedAt])).toEqual([
      ['t1', at(3)],
      ['t2', null],
    ]);
  });

  it('ends a live tagging whose tag was deleted, and leaves one whose tag is missing', () => {
    const a = data({
      tags: [tag('t1', 'React', meta(4, 'device-a', true))],
      repoTags: [tagging(1, 't1', meta(5)), tagging(2, 'gone', meta(1))],
    });

    const result = mergeSyncData(a, EMPTY_SYNC_DATA);

    expect(result.data.repoTags.map((t) => [t.repoId, t.deletedAt !== null])).toEqual([
      [1, true],
      [2, false],
    ]);
    expect(result.derived.repoTags).toEqual(['1:t1']);
    expect(result.removed.repoTags).toEqual([]);
  });
});

describe('saved repositories and import batches (FR-19, T8.15)', () => {
  it('brings a repository saved on one device to the other, without a private name', () => {
    const a = data({ savedRepos: [saved(11, 'example-org/kept', meta(1))] });
    const b = data({ savedRepos: [saved(12, null, meta(2, 'device-b'))] });

    const merged = mergeSyncData(a, b).data;

    expect(merged.savedRepos.map((s) => [s.repoId, s.fullName])).toEqual([
      [11, 'example-org/kept'],
      [12, null],
    ]);
  });

  it('merges a batch as one record, keeping its origin device', () => {
    const older = batch('b1', 'device-a', meta(1));
    const newer = batch('b1', 'device-a', meta(3, 'device-a'), {
      items: [{ repoId: 3001, action: 'star', folderId: null, status: 'done' }],
    });

    const merged = mergeSyncData(
      data({ importBatches: [newer] }),
      data({ importBatches: [older] }),
    );

    expect(merged.data.importBatches).toEqual([newer]);
  });
});

describe('merge properties (seeded random states)', () => {
  it('is commutative', () => {
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const random = seeded(seed);
      const a = randomSyncData(random);
      const b = randomSyncData(random);

      expect(mergeSyncData(a, b).data, `seed ${String(seed)}`).toEqual(mergeSyncData(b, a).data);
    }
  });

  it('gives a state that merging with itself, nothing or either input leaves as it is', () => {
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const random = seeded(seed);
      const a = randomSyncData(random);
      const b = randomSyncData(random);
      const merged = mergeSyncData(a, b).data;
      const label = `seed ${String(seed)}`;

      expect(mergeSyncData(merged, merged).data, label).toEqual(merged);
      expect(mergeSyncData(merged, EMPTY_SYNC_DATA).data, label).toEqual(merged);
      expect(mergeSyncData(merged, a).data, label).toEqual(merged);
      expect(mergeSyncData(b, merged).data, label).toEqual(merged);
    }
  });

  it('reports no derived change and no removal for a state that is already merged', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed);
      const merged = mergeSyncData(randomSyncData(random), randomSyncData(random)).data;
      const again = mergeSyncData(merged, merged);

      expect(Object.values(again.derived).flat(), `seed ${String(seed)}`).toEqual([]);
      expect(Object.values(again.removed).flat(), `seed ${String(seed)}`).toEqual([]);
      expect(again.repairs).toEqual([]);
    }
  });
});
