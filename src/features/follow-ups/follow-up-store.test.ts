import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import { FOLLOW_UP_REASON_MAX } from './follow-up-schema';
import { createFollowUpStore } from './follow-up-store';

const testDb = setupTestDb();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function setup() {
  const deps = testStoreDeps(testDb());
  return { ...deps, store: createFollowUpStore(testDb(), deps) };
}

const at = (offsetMs: number) => new Date(USER_NOW + offsetMs).toISOString();

/** A notification shown for `repoId` at its fire time `offsetMs` after USER_NOW. */
const shown = (repoId: number, offsetMs: number) => ({ repoId, nextFireAt: at(offsetMs) });

describe('follow-up-store: set', () => {
  it('opens a follow-up that fires at its due time, with SyncMeta and a trimmed reason', async () => {
    const { store } = setup();

    const saved = await store.set(1001, { dueAt: USER_NOW + DAY, reason: '  Read the docs ' });

    const followUp = {
      repoId: 1001,
      dueAt: at(DAY),
      snoozedUntil: null,
      nextFireAt: at(DAY),
      reason: 'Read the docs',
      status: 'open',
      lastNotifiedAt: null,
      updatedAt: USER_NOW_ISO,
      deletedAt: null,
      deviceId: TEST_DEVICE,
    };
    expect(saved).toEqual({ success: true, data: followUp });
    expect(await store.get(1001)).toEqual(followUp);
  });

  it('stores a blank reason as none and refuses a reason over 280 characters', async () => {
    const { store } = setup();

    expect(await store.set(1, { dueAt: USER_NOW + DAY, reason: '   ' })).toMatchObject({
      data: { reason: null },
    });
    expect(await store.set(2, { dueAt: USER_NOW, reason: 'x'.repeat(281) })).toEqual({
      success: false,
      error: {
        code: 'reason-too-long',
        max: FOLLOW_UP_REASON_MAX,
        messageKey: 'errors.followUps.reasonTooLong',
      },
    });
    expect(await store.get(2)).toBeNull();
  });

  it('refuses a date that is not a valid instant', async () => {
    const { store } = setup();

    for (const dueAt of [Number.NaN, Number.POSITIVE_INFINITY, 8.64e15 + 1]) {
      expect(await store.set(1, { dueAt })).toEqual({
        success: false,
        error: { code: 'invalid-date', messageKey: 'errors.followUps.invalidDate' },
      });
    }
    expect(await store.findAll()).toEqual([]);
  });

  it('does not write again when nothing changed', async () => {
    const { store, clock } = setup();
    const first = await store.set(1, { dueAt: USER_NOW + DAY, reason: 'same' });
    clock.advance(1000);

    expect(await store.set(1, { dueAt: USER_NOW + DAY, reason: 'same' })).toEqual(first);
  });

  it('replaces a snoozed and notified follow-up with a new open one, stamped later', async () => {
    const { store, clock } = setup();
    await store.set(1, { dueAt: USER_NOW - DAY });
    await store.markNotified([shown(1, -DAY)], USER_NOW);
    await store.snooze(1, USER_NOW + HOUR);
    clock.advance(5000);

    expect(await store.set(1, { dueAt: USER_NOW + 2 * DAY })).toMatchObject({
      data: {
        dueAt: at(2 * DAY),
        snoozedUntil: null,
        nextFireAt: at(2 * DAY),
        lastNotifiedAt: null,
        updatedAt: stampAt(5000),
      },
    });
  });
});

describe('follow-up-store: snooze', () => {
  it('moves the item: nextFireAt = snoozedUntil ?? dueAt, and the due date stays', async () => {
    const { store, clock } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    clock.advance(1000);

    const snoozed = await store.snooze(1, USER_NOW + DAY);

    expect(snoozed).toMatchObject({
      success: true,
      data: { dueAt: at(-HOUR), snoozedUntil: at(DAY), nextFireAt: at(DAY), status: 'open' },
    });
    expect(await testDb().followUps.where('nextFireAt').equals(at(DAY)).primaryKeys()).toEqual([1]);
  });

  it('refuses a time that is not in the future, a missing and a done follow-up', async () => {
    const { store } = setup();
    await store.set(1, { dueAt: USER_NOW });
    await store.set(2, { dueAt: USER_NOW });
    await store.complete(2);

    expect(await store.snooze(1, USER_NOW)).toMatchObject({ error: { code: 'in-the-past' } });
    expect(await store.snooze(3, USER_NOW + DAY)).toMatchObject({ error: { code: 'not-found' } });
    expect(await store.snooze(2, USER_NOW + DAY)).toMatchObject({ error: { code: 'not-open' } });
    expect(await store.snooze(1, Number.NaN)).toMatchObject({ error: { code: 'invalid-date' } });
  });
});

describe('follow-up-store: done and remove', () => {
  it('done keeps the record and takes it out of the nextFireAt index', async () => {
    const { store } = setup();
    await store.set(1, { dueAt: USER_NOW + DAY });
    await store.set(2, { dueAt: USER_NOW + HOUR });

    expect(await store.complete(1)).toMatchObject({
      data: { status: 'done', nextFireAt: null },
    });
    expect(await testDb().followUps.orderBy('nextFireAt').primaryKeys()).toEqual([2]);
    expect(await store.get(1)).toMatchObject({ status: 'done' });
    expect((await store.listOpen()).map((item) => item.repoId)).toEqual([2]);
    expect(await store.complete(1)).toMatchObject({ success: true, data: { status: 'done' } });
    expect(await store.complete(9)).toMatchObject({ error: { code: 'not-found' } });
  });

  it('remove leaves a tombstone without its reason, and set brings it back', async () => {
    const { store, clock } = setup();
    await store.set(1, { dueAt: USER_NOW + DAY, reason: 'private' });
    clock.advance(1000);

    expect(await store.remove(1)).toEqual({ success: true, data: undefined });
    expect(await store.get(1)).toBeNull();
    expect(await store.findAll()).toEqual([
      expect.objectContaining({ reason: null, nextFireAt: null, deletedAt: stampAt(1000) }),
    ]);
    expect(await store.remove(1)).toEqual({ success: true, data: undefined });

    clock.advance(1000);
    expect(await store.set(1, { dueAt: USER_NOW + DAY })).toMatchObject({
      data: { deletedAt: null, updatedAt: stampAt(2000), nextFireAt: at(DAY) },
    });
  });
});

describe('follow-up-store: what the reminders read', () => {
  it('lists the open follow-ups by nextFireAt, then by repository', async () => {
    const { store } = setup();
    await store.set(3, { dueAt: USER_NOW + DAY });
    await store.set(1, { dueAt: USER_NOW + 2 * DAY });
    await store.set(2, { dueAt: USER_NOW + DAY });

    expect((await store.listOpen()).map((item) => item.repoId)).toEqual([2, 3, 1]);
  });

  it('finds the due follow-ups not yet notified for their current nextFireAt', async () => {
    const { store } = setup();
    await store.set(1, { dueAt: USER_NOW - DAY });
    await store.set(2, { dueAt: USER_NOW - HOUR });
    await store.set(3, { dueAt: USER_NOW });
    await store.set(4, { dueAt: USER_NOW + 1 });
    await store.markNotified([shown(2, -HOUR)], USER_NOW - HOUR);

    expect((await store.dueForNotification(USER_NOW)).map((item) => item.repoId)).toEqual([1, 3]);
    expect(await store.countDue(USER_NOW)).toBe(3);
    expect(await store.nextFireAfter(USER_NOW)).toBe(USER_NOW + 1);
  });

  it('notifies a snoozed item again once its snooze time passes', async () => {
    const { store, clock } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    await store.markNotified([shown(1, -HOUR)], USER_NOW);
    await store.snooze(1, USER_NOW + HOUR);

    expect(await store.dueForNotification(USER_NOW + HOUR - 1)).toEqual([]);
    clock.advance(HOUR);
    expect((await store.dueForNotification(USER_NOW + HOUR)).map((item) => item.repoId)).toEqual([
      1,
    ]);
  });

  it('does not trust a notification mark ahead of the clock, so the item still notifies (review M1)', async () => {
    const { store, clock } = setup();
    const ids = async (now: number) =>
      (await store.dueForNotification(now)).map((item) => item.repoId);
    await store.set(1, { dueAt: USER_NOW - HOUR });
    await store.set(2, { dueAt: USER_NOW - HOUR });
    // A check ran while the clock was a year ahead, then the clock was put right.
    await store.markNotified([shown(1, -HOUR)], USER_NOW + 365 * DAY);
    await store.markNotified([shown(2, -HOUR)], USER_NOW);

    expect(await ids(USER_NOW)).toEqual([1]);
    expect(await store.set(1, { dueAt: USER_NOW - HOUR })).toMatchObject({
      data: { lastNotifiedAt: at(365 * DAY) },
    });
    expect(await ids(USER_NOW)).toEqual([1]);

    await store.snooze(1, USER_NOW + HOUR);
    clock.advance(HOUR);
    expect(await ids(USER_NOW + HOUR)).toEqual([1]);
    await store.markNotified([shown(1, HOUR)], USER_NOW + HOUR);
    expect(await ids(USER_NOW + HOUR)).toEqual([]);
  });

  it('marks notifications without restamping the record, and skips others', async () => {
    const { store } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    await store.set(2, { dueAt: USER_NOW - HOUR });
    await store.complete(2);
    const before = await store.get(1);

    expect(
      await store.markNotified(
        [1, 2, 3].map((id) => shown(id, -HOUR)),
        USER_NOW + 5,
      ),
    ).toEqual({
      success: true,
      data: undefined,
    });
    expect(await store.get(1)).toEqual({ ...before, lastNotifiedAt: at(5) });
    expect(await store.get(2)).toMatchObject({ lastNotifiedAt: null });
    expect(await store.nextFireAfter(USER_NOW + 5)).toBeNull();
  });

  it('marks only the items whose fire time is still the one shown (review L2)', async () => {
    const { store } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    await store.set(2, { dueAt: USER_NOW - HOUR });
    // While the notification shows, a tab gives item 1 another date in the past.
    await store.set(1, { dueAt: USER_NOW - 2 * HOUR });

    await store.markNotified([shown(1, -HOUR), shown(2, -HOUR)], USER_NOW);

    expect(await store.get(1)).toMatchObject({ nextFireAt: at(-2 * HOUR), lastNotifiedAt: null });
    expect(await store.get(2)).toMatchObject({ lastNotifiedAt: at(0) });
    expect((await store.dueForNotification(USER_NOW)).map((item) => item.repoId)).toEqual([1]);
  });
});
