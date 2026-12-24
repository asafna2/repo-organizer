import { describe, expect, it } from 'vitest';
import { formatDayMonth, formatDayMonthTime } from './day-month';

// D62: when the backup was last saved ("23 בדצמבר, 15:10") and when the new token expires
// ("23 בדצמבר"), with the month's name and a 24-hour time in both languages.

const SAVED = '2026-12-23T13:10:00.000Z';

describe('formatDayMonth', () => {
  it('gives the day and the name of the month in the interface language', () => {
    expect(formatDayMonth(SAVED, 'he', 'Asia/Jerusalem')).toBe('23 בדצמבר');
    expect(formatDayMonth(SAVED, 'en', 'Asia/Jerusalem')).toBe('December 23');
  });

  it('takes the day of the zone given', () => {
    expect(formatDayMonth('2026-12-23T23:30:00.000Z', 'en', 'Asia/Jerusalem')).toBe('December 24');
    expect(formatDayMonth('2026-12-23T23:30:00.000Z', 'en', 'UTC')).toBe('December 23');
  });

  it('reads an epoch time as well as an ISO time', () => {
    expect(formatDayMonth(Date.parse(SAVED), 'en', 'UTC')).toBe('December 23');
  });
});

describe('formatDayMonthTime', () => {
  it('adds a 24-hour time after a comma, in Hebrew as in English', () => {
    expect(formatDayMonthTime(SAVED, 'he', 'Asia/Jerusalem')).toBe('23 בדצמבר, 15:10');
    expect(formatDayMonthTime(SAVED, 'en', 'Asia/Jerusalem')).toBe('December 23, 15:10');
  });

  it('writes the hours with two digits, also in the morning', () => {
    expect(formatDayMonthTime('2026-12-23T07:05:00.000Z', 'en', 'UTC')).toBe('December 23, 07:05');
  });

  it("uses the browser's zone when none is given", () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    expect(formatDayMonthTime(SAVED, 'he')).toBe(formatDayMonthTime(SAVED, 'he', zone));
  });
});
