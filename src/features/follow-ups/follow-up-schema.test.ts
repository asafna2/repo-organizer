import { describe, expect, it } from 'vitest';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { FOLLOW_UP_REASON_MAX, followUpRecordSchema } from './follow-up-schema';

describe('followUpRecordSchema', () => {
  it('accepts an open, a snoozed, a done and a deleted follow-up', () => {
    const records = [
      followUpFixture(1),
      followUpFixture(2, {
        snoozedUntil: '2026-11-06T07:00:00.000Z',
        nextFireAt: '2026-11-06T07:00:00.000Z',
      }),
      followUpFixture(3, { status: 'done', nextFireAt: null }),
      followUpFixture(4, {
        nextFireAt: null,
        reason: null,
        deletedAt: '2026-11-02T10:00:00.000Z',
      }),
    ];

    for (const record of records) {
      expect(followUpRecordSchema.parse(record)).toEqual(record);
    }
  });

  it('stores every instant in the canonical toISOString form, so the index sorts by time', () => {
    const parsed = followUpRecordSchema.parse(
      followUpFixture(1, {
        dueAt: '2026-11-05T07:00:00Z',
        nextFireAt: '2026-11-05T07:00:00Z',
        lastNotifiedAt: '2026-11-01T07:00:00.5Z',
      }),
    );

    expect(parsed.dueAt).toBe('2026-11-05T07:00:00.000Z');
    expect(parsed.nextFireAt).toBe('2026-11-05T07:00:00.000Z');
    expect(parsed.lastNotifiedAt).toBe('2026-11-01T07:00:00.500Z');
  });

  it.each([
    ['an open follow-up without nextFireAt', { nextFireAt: null }],
    ['an open follow-up that fires at another time', { nextFireAt: '2026-11-09T07:00:00.000Z' }],
    [
      'a snoozed follow-up that fires at its due time',
      { snoozedUntil: '2026-11-06T07:00:00.000Z' },
    ],
    ['a done follow-up that still fires', { status: 'done' }],
    ['a tombstone that still fires', { deletedAt: '2026-11-02T10:00:00.000Z' }],
    ['a reason over the limit', { reason: 'x'.repeat(FOLLOW_UP_REASON_MAX + 1) }],
    ['a date that is not ISO 8601', { dueAt: '2026-11-05 07:00' }],
    ['an unknown status', { status: 'snoozed' }],
  ])('rejects %s', (_label, patch) => {
    expect(followUpRecordSchema.safeParse({ ...followUpFixture(1), ...patch }).success).toBe(false);
  });

  it('allows 280 characters of reason and returns a frozen record', () => {
    const parsed = followUpRecordSchema.parse(
      followUpFixture(1, { reason: 'א'.repeat(FOLLOW_UP_REASON_MAX) }),
    );

    expect(FOLLOW_UP_REASON_MAX).toBe(280);
    expect(Object.isFrozen(parsed)).toBe(true);
  });
});
