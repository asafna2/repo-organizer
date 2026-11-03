import { beforeEach, describe, expect, it, vi } from 'vitest';
import { USER_NOW, testStoreDeps } from '../../../tests/support/user-data';
import { getDb } from '@/shared/db/db';
import { logger } from '@/shared/logger';
import { createFollowUpActions } from './follow-up-actions';
import { createFollowUpStore } from './follow-up-store';

// T5.07, PRD 3.6: every follow-up edit of the dashboard (set, snooze, done, remove) refreshes the
// reminders once it was written, so the badge and the next alarm follow at once instead of at the
// next 15-minute check. A refused edit writes nothing and refreshes nothing; a refresh that fails
// is logged and leaves the edit as it was.
const DAY = 24 * 60 * 60_000;

function setUp(refresh = vi.fn(() => Promise.resolve())) {
  const store = createFollowUpStore(getDb(), testStoreDeps(getDb()));
  return { refresh, actions: createFollowUpActions(store, { refresh }) };
}

beforeEach(async () => {
  await getDb().followUps.clear();
});

describe('createFollowUpActions', () => {
  it('refreshes the reminders after each change that was written', async () => {
    const { refresh, actions } = setUp();

    expect((await actions.set(7, { dueAt: USER_NOW + DAY, reason: 'Check it' })).success).toBe(
      true,
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    expect((await actions.snooze(7, USER_NOW + 2 * DAY)).success).toBe(true);
    expect((await actions.complete(7)).success).toBe(true);
    expect((await actions.remove(7)).success).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(4);
    expect((await getDb().followUps.get(7))?.deletedAt).not.toBeNull();
  });

  it('does not refresh after a refused change', async () => {
    const { refresh, actions } = setUp();
    await actions.set(7, { dueAt: USER_NOW + DAY });
    refresh.mockClear();

    const past = await actions.snooze(7, USER_NOW - 1);
    const long = await actions.set(8, { dueAt: USER_NOW + DAY, reason: 'x'.repeat(281) });

    expect(past.success ? null : past.error.code).toBe('in-the-past');
    expect(long.success ? null : long.error.code).toBe('reason-too-long');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('keeps a written change when the refresh fails, and logs it', async () => {
    const warn = vi.spyOn(logger, 'warn');
    const { actions } = setUp(vi.fn(() => Promise.reject(new Error('no badge here'))));

    const result = await actions.set(7, { dueAt: USER_NOW + DAY });

    expect(result.success).toBe(true);
    expect((await getDb().followUps.get(7))?.status).toBe('open');
    expect(warn).toHaveBeenCalledOnce();
  });
});
