// Code review M4, re-review N16: a record the user changed while the merge ran (touched) goes out
// as the user left it when that edit is newer than the merge's own version, even when the merge
// restamped its version later (a derived change). Otherwise the restamped version would win on
// every other device, and the user's edit would be lost in the next round.
import { describe, expect, it } from 'vitest';
import { data, folder, meta } from '../../../tests/support/sync-data';
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import { withTouched, type TouchedInput } from './local-apply';
import { SYNC_COLLECTIONS } from './sync-data';

function touched(keys: Partial<Record<string, readonly string[]>>): TouchedInput['touched'] {
  return Object.fromEntries(
    SYNC_COLLECTIONS.map((c) => [c, new Set(keys[c] ?? [])]),
  ) as unknown as TouchedInput['touched'];
}

const snapshot = (input: Parameters<typeof data>[0]) => data(input) as unknown as UserDataSnapshot;

describe('withTouched', () => {
  const read = folder('f1', 'Old', null, meta(1));
  const restamped = folder('f1', 'Old', null, meta(5));
  const renamed = folder('f1', 'Renamed during the sync', null, meta(3));

  it('sends a touched folder as the user renamed it, over a later restamp of the merge', () => {
    const out = withTouched({
      final: data({ folders: [restamped] }),
      merged: data({ folders: [read] }),
      current: snapshot({ folders: [renamed] }),
      read: snapshot({ folders: [read] }),
      touched: touched({ folders: ['f1'] }),
    });

    expect(out.folders).toEqual([renamed]);
  });

  it('keeps the merge version of a record nobody touched', () => {
    const out = withTouched({
      final: data({ folders: [restamped] }),
      merged: data({ folders: [read] }),
      current: snapshot({ folders: [renamed] }),
      read: snapshot({ folders: [read] }),
      touched: touched({}),
    });

    expect(out.folders).toEqual([restamped]);
  });
});
