import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './relative-time';

const NOW = Date.parse('2026-11-03T12:00:00Z');

function ago(ms: number): string {
  return new Date(NOW - ms).toISOString();
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatRelativeTime', () => {
  it.each([
    [ago(10_000), 'now'],
    [ago(4 * MINUTE), '4 minutes ago'],
    [ago(3 * HOUR), '3 hours ago'],
    [ago(DAY), 'yesterday'],
    [ago(6 * DAY), '6 days ago'],
    [ago(60 * DAY), '2 months ago'],
    [ago(800 * DAY), '2 years ago'],
    [new Date(NOW + 5 * MINUTE).toISOString(), 'in 5 minutes'],
  ])('describes %s in English as %j', (iso, expected) => {
    expect(formatRelativeTime(iso, NOW, 'en')).toBe(expected);
  });

  it('describes the same moments in Hebrew', () => {
    expect(formatRelativeTime(ago(4 * MINUTE), NOW, 'he')).toBe('לפני 4 דקות');
    expect(formatRelativeTime(ago(6 * DAY), NOW, 'he')).toBe('לפני 6 ימים');
  });

  it('returns null for a value that is not a date', () => {
    expect(formatRelativeTime('soon', NOW, 'en')).toBeNull();
  });
});
