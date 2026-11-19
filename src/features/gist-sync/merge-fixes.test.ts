// Fix round (code review H2, H3, H4, M2, T5): the merge keeps a saved repository's name over none,
// moves a tagging or a membership that arrives after its tag or folder was merged away instead of
// ending it, leaves children whose parent is missing (unreadable here, or not here yet) as they
// are, prunes devices not seen for 180 days, and stays commutative and a fixed point with the
// tombstone cleanup on.
import { describe, expect, it } from 'vitest';
import { randomSyncData, seeded } from '../../../tests/support/sync-data-gen';
import {
  T0,
  at,
  data,
  folder,
  item,
  link,
  meta,
  saved,
  tag,
  tagging,
} from '../../../tests/support/sync-data';
import { sameRecord } from './lww';
import { mergeSyncData } from './merge';
import { SYNC_COLLECTIONS, keyOf } from './sync-data';
import { DEVICE_HORIZON_MS } from './tombstone-gc';

const DAY = 24 * 60 * 60_000;

describe('names over none (code review H2)', () => {
  it('keeps the saved name when a device without a row sends the same version nameless', () => {
    const named = saved(31, 'example-org/kept', meta(1));
    const nameless = saved(31, null, meta(1));

    expect(
      mergeSyncData(data({ savedRepos: [named] }), data({ savedRepos: [nameless] })).data
        .savedRepos,
    ).toEqual([named]);
    expect(
      mergeSyncData(data({ savedRepos: [nameless] }), data({ savedRepos: [named] })).data
        .savedRepos,
    ).toEqual([named]);
  });

  it('keeps the name when a newer version comes without it', () => {
    const named = saved(31, 'example-org/kept', meta(1));
    const newer = saved(31, null, meta(5, 'device-b'));

    const merged = mergeSyncData(data({ savedRepos: [named] }), data({ savedRepos: [newer] }));

    expect(merged.data.savedRepos.map((s) => [s.fullName, s.updatedAt])).toEqual([
      ['example-org/kept', at(5)],
    ]);
  });
});

describe('children that arrive after their twin was merged away (code review H3)', () => {
  it('moves a tagging of a tag ended as a duplicate to the tag that kept the name', () => {
    // B merged A's "rust" (t-z) into its own (t-a); A then tagged repository 2 with t-z.
    const afterB = data({
      tags: [
        tag('t-a', 'rust', meta(2, 'device-b')),
        tag('t-z', 'rust', meta(3, 'device-b', true)),
      ],
    });
    const onA = data({
      tags: [tag('t-z', 'rust', meta(1))],
      repoTags: [tagging(2, 't-z', meta(4))],
    });

    const merged = mergeSyncData(onA, afterB).data;

    expect(merged.repoTags.map((t) => [t.repoId, t.tagId, t.deletedAt === null])).toEqual([
      [2, 't-a', true],
      [2, 't-z', false],
    ]);
  });

  it('moves a membership and a link of a folder twin merged away into the folder that stayed', () => {
    const afterB = data({
      folders: [
        folder('f-a', 'Work', null, meta(2, 'device-b')),
        folder('f-z', 'Work', null, meta(3, 'device-b', true)),
      ],
    });
    const onA = data({
      folders: [folder('f-z', 'Work', null, meta(1))],
      folderItems: [item('f-z', 9, meta(4))],
      links: [link('l1', { folderId: 'f-z' }, 'https://example.com/', meta(4))],
    });

    const merged = mergeSyncData(onA, afterB).data;

    expect(merged.folderItems.filter((i) => i.deletedAt === null).map((i) => i.folderId)).toEqual([
      'f-a',
    ]);
    expect(merged.links.map((l) => [l.folderId, l.deletedAt])).toEqual([['f-a', null]]);
  });
});

describe('children of a missing parent (code review H4)', () => {
  it('leaves memberships, links, taggings and subfolders of a missing parent as they are', () => {
    const input = data({
      folders: [folder('child', 'Child', 'unreadable', meta(1))],
      folderItems: [item('unreadable', 9, meta(1))],
      links: [link('l1', { folderId: 'unreadable' }, 'https://example.com/', meta(1))],
      repoTags: [tagging(9, 'unreadable-tag', meta(1))],
    });

    const result = mergeSyncData(input, data({}));

    expect(result.data).toMatchObject({
      folders: input.folders,
      folderItems: input.folderItems,
      links: input.links,
      repoTags: input.repoTags,
    });
    expect(result.repairs).toEqual([]);
    expect(Object.values(result.derived).flat()).toEqual([]);
  });
});

describe('the devices map (code review M2)', () => {
  it('drops devices not seen within the horizon when the cleanup runs', () => {
    const now = T0 + 200 * DAY;
    const devices = {
      old: { lastSyncedAt: new Date(now - DEVICE_HORIZON_MS - DAY).toISOString() },
      recent: { lastSyncedAt: new Date(now - DAY).toISOString() },
    };

    expect(
      Object.keys(mergeSyncData(data({ devices }), data({}), { collectAt: now }).data.devices),
    ).toEqual(['recent']);
  });
});

describe('merge properties with the cleanup on (T5)', () => {
  const collectAt = T0 + 100 * DAY;

  it('is commutative, and merging again only drops more old tombstones, never live data', () => {
    // A rule's tombstone carries its record's old stamp (+1 ms) until the sync stamps it, so a
    // second pass of the cleanup may drop it: the only change a second pass may make.
    for (let seed = 1; seed <= 300; seed += 1) {
      const random = seeded(seed);
      const a = randomSyncData(random);
      const b = randomSyncData(random);
      const merged = mergeSyncData(a, b, { collectAt }).data;
      const again = mergeSyncData(merged, merged, { collectAt }).data;
      const label = `seed ${String(seed)}`;

      expect(mergeSyncData(b, a, { collectAt }).data, label).toEqual(merged);
      for (const collection of SYNC_COLLECTIONS) {
        const kept = new Set(again[collection].map((r) => keyOf(collection, r)));
        const dropped = merged[collection].filter((r) => !kept.has(keyOf(collection, r)));
        expect(
          dropped.every((r) => r.deletedAt !== null),
          label,
        ).toBe(true);
        expect(
          again[collection].every((r) => merged[collection].some((m) => sameRecord(m, r))),
          label,
        ).toBe(true);
      }
    }
  });
});
