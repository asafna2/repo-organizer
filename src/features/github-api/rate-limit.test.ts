import { describe, expect, it } from 'vitest';
import {
  SECONDARY_BACKOFF_MS,
  classifyLimit,
  readRateLimit,
  retryAfterMs,
  secondaryBackoffMs,
} from './rate-limit';

const NOW = Date.UTC(2026, 10, 3, 9, 30, 0);

describe('readRateLimit', () => {
  it('reads the x-ratelimit headers, with the reset time in epoch milliseconds', () => {
    const headers = new Headers({
      'x-ratelimit-limit': '5000',
      'x-ratelimit-remaining': '4321',
      'x-ratelimit-used': '679',
      'x-ratelimit-reset': '1900000000',
      'x-ratelimit-resource': 'core',
    });

    expect(readRateLimit(headers)).toEqual({
      limit: 5000,
      remaining: 4321,
      used: 679,
      resetAt: 1_900_000_000_000,
      resource: 'core',
    });
  });

  it('reads a number of more than 10 digits as unknown (security review L2)', () => {
    const headers = new Headers({
      'x-ratelimit-reset': '86400000000000',
      'x-ratelimit-used': '1'.repeat(11),
    });

    expect(readRateLimit(headers)).toMatchObject({ resetAt: null, used: null });
  });

  it('reads absent or malformed headers as unknown', () => {
    const headers = new Headers({ 'x-ratelimit-remaining': 'many', 'x-ratelimit-limit': '-1' });

    expect(readRateLimit(headers)).toEqual({
      limit: null,
      remaining: null,
      used: null,
      resetAt: null,
      resource: null,
    });
  });
});

describe('retryAfterMs', () => {
  it('reads retry-after in seconds', () => {
    expect(retryAfterMs(new Headers({ 'retry-after': '30' }), NOW)).toBe(30_000);
  });

  it('reads retry-after as an HTTP date, relative to now and never negative', () => {
    const later = new Date(NOW + 90_000).toUTCString();
    const earlier = new Date(NOW - 90_000).toUTCString();

    expect(retryAfterMs(new Headers({ 'retry-after': later }), NOW)).toBe(90_000);
    expect(retryAfterMs(new Headers({ 'retry-after': earlier }), NOW)).toBe(0);
  });

  it('waits at most 15 minutes, however long retry-after asks for (security review L2)', () => {
    const nextWeek = new Date(NOW + 7 * 24 * 60 * 60_000).toUTCString();

    expect(retryAfterMs(new Headers({ 'retry-after': '86400' }), NOW)).toBe(15 * 60_000);
    expect(retryAfterMs(new Headers({ 'retry-after': nextWeek }), NOW)).toBe(15 * 60_000);
    expect(retryAfterMs(new Headers({ 'retry-after': '9'.repeat(400) }), NOW)).toBeNull();
  });

  it('is null when the header is absent or unreadable', () => {
    expect(retryAfterMs(new Headers(), NOW)).toBeNull();
    expect(retryAfterMs(new Headers({ 'retry-after': 'soon' }), NOW)).toBeNull();
  });
});

describe('secondaryBackoffMs', () => {
  it('honors retry-after when GitHub sends it', () => {
    expect(secondaryBackoffMs(0, 5000)).toBe(5000);
    expect(secondaryBackoffMs(2, 5000)).toBe(5000);
  });

  it('waits 1, 2 and then 4 minutes without retry-after (PRD 3.5), and no longer', () => {
    expect(SECONDARY_BACKOFF_MS).toEqual([60_000, 120_000, 240_000]);
    expect([0, 1, 2, 3, 9].map((attempt) => secondaryBackoffMs(attempt, null))).toEqual([
      60_000, 120_000, 240_000, 240_000, 240_000,
    ]);
  });
});

describe('classifyLimit', () => {
  const remainingZero = new Headers({ 'x-ratelimit-remaining': '0' });
  const remainingSome = new Headers({ 'x-ratelimit-remaining': '12' });
  const retryAfter = new Headers({ 'x-ratelimit-remaining': '12', 'retry-after': '60' });
  const secondaryText = 'You have exceeded a secondary rate limit. Please wait a few minutes.';

  it.each([
    ['403 with no requests left', 403, remainingZero, null, 'primary'],
    ['429 with no requests left', 429, remainingZero, null, 'primary'],
    ['403 with retry-after', 403, retryAfter, null, 'secondary'],
    ["403 with GitHub's secondary limit message", 403, remainingSome, secondaryText, 'secondary'],
    ['429 with requests left', 429, remainingSome, null, 'secondary'],
    ['403 for a missing permission', 403, remainingSome, 'Resource not accessible', null],
    ['404', 404, remainingZero, null, null],
    ['500 with retry-after', 500, retryAfter, null, null],
  ] as const)('classifies %s', (_label, status, headers, message, expected) => {
    expect(classifyLimit(status, headers, message)).toBe(expected);
  });
});
