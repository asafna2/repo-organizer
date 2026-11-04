import { describe, expect, it } from 'vitest';
import { formatDuration } from './duration';

// How long something takes, as people say it: "2 seconds", "5 minutes", "2 hours" (or "שעתיים").
// The unit grows with the length; a second is the least, so a run never takes "0 seconds".

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

describe('formatDuration', () => {
  it('counts whole seconds under a minute, rounded up, one at least', () => {
    expect(formatDuration(0, 'en')).toBe('1 second');
    expect(formatDuration(1500, 'en')).toBe('2 seconds');
    expect(formatDuration(59 * SECOND, 'en')).toBe('59 seconds');
  });

  it('counts minutes under an hour and hours above, rounded', () => {
    expect(formatDuration(MINUTE, 'en')).toBe('1 minute');
    expect(formatDuration(5 * MINUTE + 2 * SECOND, 'en')).toBe('5 minutes');
    expect(formatDuration(HOUR + SECOND, 'en')).toBe('1 hour');
    expect(formatDuration(2.4 * HOUR, 'en')).toBe('2 hours');
  });

  it('speaks Hebrew too', () => {
    expect(formatDuration(2 * SECOND, 'he')).toBe('שתי שניות');
    expect(formatDuration(8 * MINUTE, 'he')).toBe('8 דקות');
    expect(formatDuration(2 * HOUR, 'he')).toBe('שעתיים');
  });

  it('treats a negative length as no time at all', () => {
    expect(formatDuration(-5 * MINUTE, 'en')).toBe('1 second');
  });
});
