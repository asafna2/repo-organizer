import { describe, expect, it } from 'vitest';
import { deepFreeze } from '../../../tests/fixtures/corpus';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { completed, deleted, nextFireAtOf, opened, snoozed } from './snooze';

const DUE = '2026-11-05T07:00:00.000Z';
const LATER = '2026-11-06T07:00:00.000Z';

describe('nextFireAtOf (PRD 3.3)', () => {
  it('is snoozedUntil ?? dueAt while open, and null when done or deleted', () => {
    const base = { dueAt: DUE, snoozedUntil: null, status: 'open', deletedAt: null } as const;

    expect(nextFireAtOf(base)).toBe(DUE);
    expect(nextFireAtOf({ ...base, snoozedUntil: LATER })).toBe(LATER);
    expect(nextFireAtOf({ ...base, status: 'done' })).toBeNull();
    expect(nextFireAtOf({ ...base, deletedAt: '2026-11-02T10:00:00.000Z' })).toBeNull();
  });
});

describe('follow-up transitions', () => {
  const record = deepFreeze(
    followUpFixture(1, {
      snoozedUntil: LATER,
      nextFireAt: LATER,
      lastNotifiedAt: DUE,
    }),
  );

  it('opens a follow-up at its due time, without snooze or notification', () => {
    expect(opened(DUE, 'Why')).toEqual({
      dueAt: DUE,
      snoozedUntil: null,
      nextFireAt: DUE,
      reason: 'Why',
      status: 'open',
      lastNotifiedAt: null,
    });
  });

  it('snoozes: the item moves to the snooze time, its due date and notification stay', () => {
    const until = '2026-11-08T07:00:00.000Z';

    expect(snoozed(record, until)).toEqual({
      ...record,
      snoozedUntil: until,
      nextFireAt: until,
    });
  });

  it('completes: done, no snooze and out of the index', () => {
    expect(completed(record)).toMatchObject({
      status: 'done',
      snoozedUntil: null,
      nextFireAt: null,
    });
    expect(completed(record).dueAt).toBe(DUE);
  });

  it('deletes: no reason, no snooze and out of the index', () => {
    expect(deleted(record)).toMatchObject({ reason: null, snoozedUntil: null, nextFireAt: null });
  });

  it('never changes its input', () => {
    snoozed(record, '2026-11-08T07:00:00.000Z');
    completed(record);
    deleted(record);

    expect(record.nextFireAt).toBe(LATER);
  });
});
