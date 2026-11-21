// T8.06 (PRD 3.7, R7): the local write of a merge never overwrites or deletes a record that
// changed after the merge read it (an edit made while the sync was on the network); the next sync
// sends that edit. Records nobody touched in between get the merged version.
import { describe, expect, it } from 'vitest';
import { data, meta, note, tag, tagging } from '../../../tests/support/sync-data';
import { EMPTY_SNAPSHOT } from '@/features/export-import/user-data-snapshot';
import { planLocalWrites } from './local-plan';
import type { KeysByCollection } from './merge';
import { EMPTY_SYNC_DATA, SYNC_COLLECTIONS } from './sync-data';

const CONTEXT = {
  rows: new Map(),
  deviceId: 'device-a',
  now: Date.parse('2026-11-19T10:00:00.000Z'),
};

const NONE = Object.fromEntries(
  SYNC_COLLECTIONS.map((c) => [c, [] as readonly string[]]),
) as unknown as KeysByCollection;

describe('planLocalWrites', () => {
  it('writes merged records over untouched ones, and keeps an edit made after the read', () => {
    const read = { ...EMPTY_SNAPSHOT, notes: [note(1, 'Old', meta(1)), note(2, 'Old', meta(1))] };
    const current = {
      ...EMPTY_SNAPSHOT,
      notes: [note(1, 'Edited meanwhile', meta(3)), note(2, 'Old', meta(1))],
    };
    const final = data({
      notes: [note(1, 'From the gist', meta(4)), note(2, 'From the gist', meta(2))],
    });

    const plan = planLocalWrites(current, read, { final, removed: NONE }, CONTEXT);

    expect(plan.puts.notes.map((n) => n.repoId)).toEqual([2]);
  });

  it('never deletes a record that appeared after the read', () => {
    const current = {
      ...EMPTY_SNAPSHOT,
      tags: [tag('t1', 'React', meta(3))],
      repoTags: [tagging(1, 't1', meta(3))],
    };
    const removed = { ...NONE, repoTags: ['1:t1'] };

    const plan = planLocalWrites(
      current,
      EMPTY_SNAPSHOT,
      { final: EMPTY_SYNC_DATA, removed },
      CONTEXT,
    );

    expect(plan.deletes.repoTags).toEqual([]);
    expect(plan.deletes.tags).toEqual([]);
  });
});
