import { describe, expect, it } from 'vitest';
import { sameRows } from './same-rows';

describe('sameRows', () => {
  it('finds two reads of the same rows the same, though the objects are new', () => {
    expect(sameRows([{ id: 1, name: 'a' }], [{ id: 1, name: 'a' }])).toBe(true);
    expect(sameRows([], [])).toBe(true);
  });

  it('tells a changed, added, removed or moved row apart', () => {
    const rows = [
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ];
    expect(
      sameRows(rows, [
        { id: 1, name: 'a' },
        { id: 2, name: 'c' },
      ]),
    ).toBe(false);
    expect(sameRows(rows, [...rows, { id: 3, name: 'c' }])).toBe(false);
    expect(sameRows(rows, rows.slice(1))).toBe(false);
    expect(sameRows(rows, rows.toReversed())).toBe(false);
  });
});
