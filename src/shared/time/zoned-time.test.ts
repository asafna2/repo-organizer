import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  epochOfWallTime,
  isTimeZone,
  startOfDay,
  systemTimeZone,
  wallTimeOf,
} from './zoned-time';

const JERUSALEM = 'Asia/Jerusalem';
const NEW_YORK = 'America/New_York';
const at = (iso: string) => Date.parse(iso);
const wall = (year: number, month: number, day: number, hour = 0, minute = 0) => ({
  ...{ year, month, day },
  ...{ hour, minute, second: 0 },
});

/** The zone's UTC offset in hours at an instant, read back through Intl. */
function offsetHours(iso: string, zone: string): number {
  const local = wallTimeOf(at(iso), zone);
  const asUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  return (asUtc - at(iso)) / 3_600_000;
}

describe('the 2026 transitions, as this runtime knows them', () => {
  it('moves Jerusalem to summer time on March 27 and back on October 25', () => {
    expect(offsetHours('2026-03-26T12:00:00Z', JERUSALEM)).toBe(2);
    expect(offsetHours('2026-03-27T12:00:00Z', JERUSALEM)).toBe(3);
    expect(offsetHours('2026-10-24T12:00:00Z', JERUSALEM)).toBe(3);
    expect(offsetHours('2026-10-25T12:00:00Z', JERUSALEM)).toBe(2);
  });

  it('moves New York to summer time on March 8 and back on November 1', () => {
    expect(offsetHours('2026-03-07T12:00:00Z', NEW_YORK)).toBe(-5);
    expect(offsetHours('2026-03-08T12:00:00Z', NEW_YORK)).toBe(-4);
    expect(offsetHours('2026-10-31T12:00:00Z', NEW_YORK)).toBe(-4);
    expect(offsetHours('2026-11-01T12:00:00Z', NEW_YORK)).toBe(-5);
  });
});

describe('wall time and instants', () => {
  it('reads the wall time of an instant in a zone', () => {
    expect(wallTimeOf(at('2026-11-02T22:30:15Z'), JERUSALEM)).toEqual({
      ...wall(2026, 11, 3, 0, 30),
      second: 15,
    });
    expect(wallTimeOf(at('2026-11-03T04:59:00Z'), NEW_YORK)).toEqual(wall(2026, 11, 2, 23, 59));
  });

  it('turns a wall time back into its instant', () => {
    expect(epochOfWallTime(wall(2026, 11, 3, 9), JERUSALEM)).toBe(at('2026-11-03T07:00:00Z'));
    expect(epochOfWallTime(wall(2026, 7, 1, 9), NEW_YORK)).toBe(at('2026-07-01T13:00:00Z'));
  });

  it('moves a time that does not exist (the spring gap) forward by the gap', () => {
    expect(epochOfWallTime(wall(2026, 3, 8, 2, 30), NEW_YORK)).toBe(at('2026-03-08T07:30:00Z'));
    expect(epochOfWallTime(wall(2026, 3, 27, 2, 30), JERUSALEM)).toBe(at('2026-03-27T00:30:00Z'));
  });

  it('takes the earlier of a time that happens twice (the autumn fold)', () => {
    expect(epochOfWallTime(wall(2026, 11, 1, 1, 30), NEW_YORK)).toBe(at('2026-11-01T05:30:00Z'));
    expect(epochOfWallTime(wall(2026, 10, 25, 1, 30), JERUSALEM)).toBe(at('2026-10-24T22:30:00Z'));
  });

  it('starts a day at local midnight, also on a 23-hour day', () => {
    const day = { year: 2026, month: 3, day: 8 };

    expect(startOfDay(day, NEW_YORK)).toBe(at('2026-03-08T05:00:00Z'));
    expect(startOfDay(addDays(day, 1), NEW_YORK)).toBe(at('2026-03-09T04:00:00Z'));
  });
});

describe('calendar arithmetic and zones', () => {
  it('adds days across months and years', () => {
    expect(addDays({ year: 2026, month: 12, day: 30 }, 3)).toEqual({
      year: 2027,
      month: 1,
      day: 2,
    });
    expect(addDays({ year: 2026, month: 3, day: 1 }, -1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
  });

  it('adds months and keeps the day inside the month', () => {
    expect(addMonths({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(addMonths({ year: 2028, month: 1, day: 31 }, 1)).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
    expect(addMonths({ year: 2026, month: 12, day: 15 }, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 15,
    });
  });

  it('knows the system zone and refuses an unknown one', () => {
    expect(isTimeZone(systemTimeZone())).toBe(true);
    expect(isTimeZone(JERUSALEM)).toBe(true);
    expect(isTimeZone('Mars/Olympus_Mons')).toBe(false);
  });
});
