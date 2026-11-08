import { describe, expect, it } from 'vitest';
import { dropCountEcho, formatRelativeTime } from './relative-time';

const NOW = Date.parse('2026-11-03T12:00:00Z');

function ago(ms: number): string {
  return new Date(NOW - ms).toISOString();
}

function ahead(ms: number): string {
  return new Date(NOW + ms).toISOString();
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatRelativeTime', () => {
  it.each([
    [ago(10_000), 'now'],
    [ago(MINUTE), '1 minute ago'],
    [ago(4 * MINUTE), '4 minutes ago'],
    [ago(HOUR), '1 hour ago'],
    [ago(2 * HOUR), '2 hours ago'],
    [ago(3 * HOUR), '3 hours ago'],
    [ago(DAY), 'yesterday'],
    [ago(6 * DAY), '6 days ago'],
    [ago(60 * DAY), '2 months ago'],
    [ago(800 * DAY), '2 years ago'],
    [ahead(5 * MINUTE), 'in 5 minutes'],
    [ahead(2 * HOUR), 'in 2 hours'],
    [ahead(60 * DAY), 'in 2 months'],
  ])('describes %s in English as %j', (iso, expected) => {
    expect(formatRelativeTime(iso, NOW, 'en')).toBe(expected);
  });

  it('describes the same moments in Hebrew', () => {
    expect(formatRelativeTime(ago(4 * MINUTE), NOW, 'he')).toBe('לפני 4 דקות');
    expect(formatRelativeTime(ago(6 * DAY), NOW, 'he')).toBe('לפני 6 ימים');
  });

  // Try-out 2026-11-08: ICU's Hebrew data writes the number after the forms for one and two,
  // "לפני חודשיים (2)" and "לפני שעה (1)"; the cards showed it.
  it.each([
    [ago(2 * HOUR), 'לפני שעתיים'],
    [ahead(2 * HOUR), 'בעוד שעתיים'],
    [ago(60 * DAY), 'לפני חודשיים'],
    [ahead(60 * DAY), 'בעוד חודשיים'],
    [ago(HOUR), 'לפני שעה'],
    [ahead(HOUR), 'בעוד שעה'],
    [ago(MINUTE), 'לפני דקה'],
    [ahead(MINUTE), 'בעוד דקה'],
  ])('describes %s in Hebrew as %j, without the number ICU repeats', (iso, expected) => {
    expect(formatRelativeTime(iso, NOW, 'he')).toBe(expected);
  });

  it('returns null for a value that is not a date', () => {
    expect(formatRelativeTime('soon', NOW, 'en')).toBeNull();
  });
});

describe('dropCountEcho', () => {
  const UNITS = ['second', 'minute', 'hour', 'day', 'week', 'month', 'year'] as const;
  const formatters = {
    auto: (locale: string) => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }),
    always: (locale: string) => new Intl.RelativeTimeFormat(locale, { numeric: 'always' }),
  } as const;

  it.each([
    ['always', -2, 'hour', 'לפני שעתיים'],
    ['always', 2, 'hour', 'בעוד שעתיים'],
    ['always', -2, 'week', 'לפני שבועיים'],
    ['always', 2, 'week', 'בעוד שבועיים'],
    ['always', -2, 'month', 'לפני חודשיים'],
    ['always', 2, 'month', 'בעוד חודשיים'],
    ['always', -2, 'day', 'לפני יומיים'],
    ['always', 2, 'day', 'בעוד יומיים'],
    ['auto', -2, 'hour', 'לפני שעתיים'],
    ['auto', 2, 'week', 'בעוד שבועיים'],
    ['auto', -2, 'month', 'לפני חודשיים'],
    ['auto', -1, 'hour', 'לפני שעה'],
    ['auto', 1, 'minute', 'בעוד דקה'],
    ['always', -1, 'week', 'לפני שבוע'],
    ['always', 1, 'month', 'בעוד חודש'],
  ] as const)('reads %s %i %s in Hebrew as %j', (numeric, value, unit, expected) => {
    expect(dropCountEcho(formatters[numeric]('he').format(value, unit), 'he')).toBe(expected);
  });

  it('leaves no number in brackets in any Hebrew form, past or future', () => {
    const texts = (['auto', 'always'] as const).flatMap((numeric) =>
      UNITS.flatMap((unit) =>
        [-2, -1, 1, 2, 3].map((value) => formatters[numeric]('he').format(value, unit)),
      ),
    );
    texts.forEach((text) => {
      expect(dropCountEcho(text, 'he')).not.toMatch(/\(\d+\)/u);
    });
  });

  it('keeps every English form as ICU writes it', () => {
    (['auto', 'always'] as const).forEach((numeric) => {
      UNITS.forEach((unit) => {
        [-2, -1, 1, 2].forEach((value) => {
          const text = formatters[numeric]('en').format(value, unit);
          expect(dropCountEcho(text, 'en')).toBe(text);
        });
      });
    });
  });

  it('keeps a bracketed number that is not at the end', () => {
    expect(dropCountEcho('(2) שעות', 'he')).toBe('(2) שעות');
  });
});
