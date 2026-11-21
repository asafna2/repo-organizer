// Re-review N2, N3: the deletion guard counts from the final local write plan (records ended by a
// tombstone put and records hard-deleted, in every entity), reports every entity's count, and
// binds its finding to the pulled write and the counts, so a confirmation fits one plan only.
import { describe, expect, it } from 'vitest';
import { data, meta, note, tag } from '../../../tests/support/sync-data';
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { LocalPlan } from './local-plan';
import { MASS_DELETE_MIN, findMassDeletion } from './mass-delete';
import { SYNC_COLLECTIONS, type SyncCollection } from './sync-data';

type Records = readonly object[];

function plan(puts: Partial<Record<SyncCollection, Records>>, deletes = puts): LocalPlan {
  const by = (source: Partial<Record<SyncCollection, Records>>) =>
    Object.fromEntries(
      SYNC_COLLECTIONS.map((c) => [c, source[c] ?? []]),
    ) as unknown as LocalPlan['puts'];
  const touched = Object.fromEntries(SYNC_COLLECTIONS.map((c) => [c, new Set()]));
  return {
    puts: by(puts),
    deletes: by(deletes),
    touched: touched as unknown as LocalPlan['touched'],
    unnamed: 0,
  };
}

const COUNT = MASS_DELETE_MIN + 10;
const liveNotes = Array.from({ length: COUNT }, (_, i) => note(i + 1, `N${String(i)}`, meta(1)));
const liveTags = Array.from({ length: 4 }, (_, i) => tag(`t${String(i)}`, `T${String(i)}`));
const current = data({ notes: liveNotes, tags: liveTags }) as unknown as UserDataSnapshot;
const ended = liveNotes.map((n) => ({ ...n, ...meta(9, 'device-b', true) }));

describe('findMassDeletion', () => {
  it('counts tombstone puts of live records, and reports every entity that loses any', () => {
    const found = findMassDeletion(
      current,
      plan({ notes: ended }, { tags: liveTags.slice(0, 2) }),
      'w1',
    );

    expect(found?.counts).toEqual({ notes: COUNT, tags: 2 });
    expect(found?.token).toBe(`w1:{"notes":${String(COUNT)},"tags":2}`);
  });

  it('counts hard deletes of live records too', () => {
    const found = findMassDeletion(current, plan({}, { notes: liveNotes }), 'w1');

    expect(found?.counts).toEqual({ notes: COUNT });
  });

  it('ignores tombstones of records already ended, and stays quiet under the limits', () => {
    const gone = data({ notes: ended }) as unknown as UserDataSnapshot;

    expect(findMassDeletion(gone, plan({ notes: ended }, {}), 'w1')).toBeNull();
    expect(findMassDeletion(current, plan({ notes: ended.slice(0, 10) }, {}), 'w1')).toBeNull();
  });

  it('binds the token to the pulled write and the counts', () => {
    const one = findMassDeletion(current, plan({ notes: ended }, {}), 'w1');
    const other = findMassDeletion(current, plan({ notes: ended }, {}), 'w2');
    const more = findMassDeletion(current, plan({ notes: ended }, { tags: liveTags }), 'w1');

    expect(new Set([one?.token, other?.token, more?.token]).size).toBe(3);
  });
});
