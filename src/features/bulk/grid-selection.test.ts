import { describe, expect, it } from 'vitest';
import { selectionKeyOf } from './grid-selection';

// FR-10, T6.08: the selection keys of a focused card or row. Space toggles it, Shift+Space selects
// the range from the anchor, Escape clears; every other key is the list's movement or nothing.
describe('selectionKeyOf', () => {
  it.each([
    [' ', false, 'toggle'],
    ['Spacebar', false, 'toggle'],
    [' ', true, 'range'],
    ['Escape', false, 'clear'],
    ['Escape', true, 'clear'],
  ] as const)('reads %j with Shift %s as %s', (key, shift, meaning) => {
    expect(selectionKeyOf(key, shift)).toBe(meaning);
  });

  it.each(['Enter', 'ArrowDown', 'a', 'Home'])('leaves %s to the list', (key) => {
    expect(selectionKeyOf(key, false)).toBeNull();
    expect(selectionKeyOf(key, true)).toBeNull();
  });
});
