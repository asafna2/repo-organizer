import { describe, expect, it } from 'vitest';
import { fixedClock, manualClock } from '@/shared/time/clock';
import {
  DUE_GROUPS,
  QUICK_PICKS,
  customDueAt,
  dueGroup,
  dueInDays,
  dueWindow,
  groupByDue,
  quickPickAt,
} from './due-calc';

const JERUSALEM = 'Asia/Jerusalem';
const NEW_YORK = 'America/New_York';
const at = (iso: string) => Date.parse(iso);

describe('quick picks at 09:00 local time, across the clock changes (PRD 3.6)', () => {
  it('tomorrow 09:00 on the evening before summer time starts', () => {
    expect(quickPickAt('tomorrow', at('2026-03-26T18:00:00Z'), JERUSALEM)).toBe(
      at('2026-03-27T06:00:00Z'),
    );
    expect(quickPickAt('tomorrow', at('2026-03-08T03:00:00Z'), NEW_YORK)).toBe(
      at('2026-03-08T13:00:00Z'),
    );
  });

  it('tomorrow 09:00 on the day before summer time ends', () => {
    expect(quickPickAt('tomorrow', at('2026-10-24T09:00:00Z'), JERUSALEM)).toBe(
      at('2026-10-25T07:00:00Z'),
    );
    expect(quickPickAt('tomorrow', at('2026-10-31T16:00:00Z'), NEW_YORK)).toBe(
      at('2026-11-01T14:00:00Z'),
    );
  });

  it('tomorrow is the next local day, even just after midnight', () => {
    expect(quickPickAt('tomorrow', at('2026-11-02T22:30:00Z'), JERUSALEM)).toBe(
      at('2026-11-04T07:00:00Z'),
    );
  });

  it('in 3 days, in a week and in a month, by calendar days and months', () => {
    expect(quickPickAt('in3Days', at('2026-03-25T08:00:00Z'), JERUSALEM)).toBe(
      at('2026-03-28T06:00:00Z'),
    );
    expect(quickPickAt('inWeek', at('2026-03-02T15:00:00Z'), NEW_YORK)).toBe(
      at('2026-03-09T13:00:00Z'),
    );
    expect(quickPickAt('inMonth', at('2026-01-31T15:00:00Z'), NEW_YORK)).toBe(
      at('2026-02-28T14:00:00Z'),
    );
    expect(quickPickAt('inMonth', at('2026-10-03T07:00:00Z'), JERUSALEM)).toBe(
      at('2026-11-03T07:00:00Z'),
    );
    expect(QUICK_PICKS).toEqual(['tomorrow', 'in3Days', 'inWeek', 'inMonth']);
  });
});

describe('a custom date (PRD 3.6)', () => {
  it('is 09:00 local by default, or the time given', () => {
    expect(customDueAt({ date: '2026-12-01' }, JERUSALEM)).toEqual({
      success: true,
      data: at('2026-12-01T07:00:00Z'),
    });
    expect(customDueAt({ date: '2026-07-01', time: '18:45' }, NEW_YORK)).toEqual({
      success: true,
      data: at('2026-07-01T22:45:00Z'),
    });
  });

  it('moves a time inside the spring gap forward', () => {
    expect(customDueAt({ date: '2026-03-08', time: '02:30' }, NEW_YORK)).toEqual({
      success: true,
      data: at('2026-03-08T07:30:00Z'),
    });
  });

  it.each([
    [{ date: '2026-02-30' }],
    [{ date: '2026-13-01' }],
    [{ date: '03/12/2026' }],
    [{ date: '2026-12-01', time: '24:00' }],
    [{ date: '2026-12-01', time: '9:5' }],
    // A half-typed year (review L6): Date.UTC would read 0075 as 1975.
    [{ date: '0075-06-01' }],
    [{ date: '0999-12-31' }],
  ])('refuses %j', (input) => {
    expect(customDueAt(input, JERUSALEM)).toEqual({
      success: false,
      error: { code: 'invalid-date', messageKey: 'errors.followUps.invalidDate' },
    });
  });
});

describe('due groups (PRD 3.6): overdue, today, the next 7 days, later', () => {
  // Noon on March 8, 2026 in New York: a 23-hour day (summer time started at 02:00).
  const now = at('2026-03-08T16:00:00Z');
  const window = dueWindow(now, NEW_YORK);

  it('ends today at local midnight and the week 7 days later, on the 23-hour day too', () => {
    expect(window).toEqual({
      now,
      tomorrowStart: at('2026-03-09T04:00:00Z'),
      weekEnd: at('2026-03-16T04:00:00Z'),
    });
  });

  it('puts a time that has come in overdue, and the rest of today in today', () => {
    expect(dueGroup(now - 1, window)).toBe('overdue');
    expect(dueGroup(now, window)).toBe('overdue');
    expect(dueGroup(now + 1, window)).toBe('today');
    expect(dueGroup(at('2026-03-09T03:30:00Z'), window)).toBe('today');
  });

  it('puts tomorrow to 7 days ahead in week, and anything after in later', () => {
    expect(dueGroup(at('2026-03-09T04:30:00Z'), window)).toBe('week');
    expect(dueGroup(at('2026-03-15T13:00:00Z'), window)).toBe('week');
    expect(dueGroup(at('2026-03-16T04:00:00Z'), window)).toBe('later');
    expect(DUE_GROUPS).toEqual(['overdue', 'today', 'week', 'later']);
  });

  it('groups items by their fire time, soonest first, and skips items without one', () => {
    const items = [
      { id: 'b', fireAt: at('2026-03-20T13:00:00Z') },
      { id: 'a', fireAt: now - 5 },
      { id: 'none', fireAt: null },
      { id: 'c', fireAt: now + 60_000 },
      { id: 'd', fireAt: now - 10 },
    ];

    const groups = groupByDue(items, (item) => item.fireAt, window);

    expect(Object.entries(groups).map(([group, list]) => [group, list.map((i) => i.id)])).toEqual([
      ['overdue', ['d', 'a']],
      ['today', ['c']],
      ['week', []],
      ['later', ['b']],
    ]);
  });
});

describe('days until a follow-up, by the local calendar', () => {
  it('counts calendar days in the zone: negative before today, 0 today', () => {
    const now = at('2026-11-03T08:00:00Z');

    expect(dueInDays(at('2026-11-01T07:00:00Z'), now, JERUSALEM)).toBe(-2);
    expect(dueInDays(at('2026-11-03T21:00:00Z'), now, JERUSALEM)).toBe(0);
    expect(dueInDays(at('2026-11-03T22:30:00Z'), now, JERUSALEM)).toBe(1);
    expect(dueInDays(at('2026-11-03T22:30:00Z'), now, NEW_YORK)).toBe(0);
  });

  it('works with an injected clock', () => {
    const clock = manualClock(at('2026-03-07T17:00:00Z'));
    const tomorrow = quickPickAt('tomorrow', clock.now(), NEW_YORK);
    clock.set(tomorrow);

    expect(dueInDays(tomorrow, fixedClock(at('2026-03-07T17:00:00Z')).now(), NEW_YORK)).toBe(1);
    expect(dueGroup(tomorrow, dueWindow(clock.now(), NEW_YORK))).toBe('overdue');
  });
});
