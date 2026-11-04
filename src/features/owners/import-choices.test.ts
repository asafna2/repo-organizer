import { describe, expect, it } from 'vitest';
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';
import {
  EMPTY_CHOICES,
  actionOf,
  choiceCounts,
  importItemsOf,
  ownerImportLoginOf,
  withMode,
  withOverride,
  withPick,
} from './import-choices';

// T7.22 (FR-19, D45, D46, D47): what the owner picker sends to `owner/import`. Only new rows that
// are picked and shown count; each takes the mode for all rows (save by default) unless the row
// overrides it, and without Starring write every row is saved. The new folder named after the
// owner is the target unless it is turned off.

function row(id: number, fields: Partial<OwnerRepoRow> = {}): OwnerRepoRow {
  return {
    id,
    name: `repo-${String(id)}`,
    description: null,
    isFork: false,
    isArchived: false,
    state: 'new',
    ...fields,
  };
}

const ROWS = [row(1), row(2), row(3, { state: 'starred' }), row(4, { isFork: true })];

describe('ownerImportLoginOf', () => {
  it('reads a GitHub login from #/owner-import/<login>', () => {
    expect(ownerImportLoginOf('/owner-import/example-org')).toBe('example-org');
    expect(ownerImportLoginOf('/owner-import/-bad')).toBeNull();
    expect(ownerImportLoginOf('/owner-import/a/b')).toBeNull();
    expect(ownerImportLoginOf('/elsewhere')).toBeNull();
  });
});

describe('the choices of the owner picker', () => {
  it('saves by default (D45), and a row can switch to a star', () => {
    const picked = withPick(withPick(EMPTY_CHOICES, 1, true), 2, true);
    const starred = withOverride(picked, 2, 'star');

    expect(actionOf(picked, 1, true)).toBe('save');
    expect(actionOf(starred, 2, true)).toBe('star');
    expect(importItemsOf(starred, ROWS, true)).toEqual([
      { id: 1, action: 'save', target: { kind: 'owner-folder' } },
      { id: 2, action: 'star', target: { kind: 'owner-folder' } },
    ]);
    expect(choiceCounts(starred, ROWS, true)).toEqual({ chosen: 2, stars: 1, saves: 1 });
  });

  it('applies the mode for all rows, and a new mode clears the row overrides', () => {
    const picked = withOverride(withPick(EMPTY_CHOICES, 1, true), 1, 'save');

    expect(actionOf(withMode(picked, 'star'), 1, true)).toBe('star');
  });

  it('saves every row without Starring write', () => {
    const choices = withMode(withPick(EMPTY_CHOICES, 1, true), 'star');

    expect(actionOf(choices, 1, false)).toBe('save');
    expect(importItemsOf(choices, ROWS, false)).toEqual([
      { id: 1, action: 'save', target: { kind: 'owner-folder' } },
    ]);
  });

  it('leaves out rows already in the library, rows not shown, and the folder when off', () => {
    const choices = [1, 3, 4].reduce((state, id) => withPick(state, id, true), {
      ...EMPTY_CHOICES,
      ownerFolder: false,
    });
    const shown = ROWS.filter((each) => !each.isFork);

    expect(importItemsOf(choices, shown, true)).toEqual([
      { id: 1, action: 'save', target: { kind: 'none' } },
    ]);
    expect(choiceCounts(withPick(choices, 1, false), shown, true)).toEqual({
      chosen: 0,
      stars: 0,
      saves: 0,
    });
  });
});
