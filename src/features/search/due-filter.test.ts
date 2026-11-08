import { describe, expect, it } from 'vitest';
import { DUE_FILTERS, isTimedDueFilter } from './due-filter';

// Phase 5 review L7: only the time groups of the due filter read "now". The library passes the
// clock to its query only for them, so the 30-second tick of the page does not filter, search and
// sort 10,000 views again when no time group is chosen.
describe('isTimedDueFilter', () => {
  it('is true for the time groups only', () => {
    expect(DUE_FILTERS.filter(isTimedDueFilter)).toEqual(['overdue', 'today', 'week', 'later']);
  });
});
