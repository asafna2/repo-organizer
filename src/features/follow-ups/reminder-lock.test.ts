import { afterEach, describe, expect, it, vi } from 'vitest';
import { REMINDER_LOCK, browserLocks, withReminderLock } from './reminder-lock';

// Phase 5 review L1: the worker and every dashboard tab take one Web Lock of the extension's
// origin for the reminder work; without the API the work runs at once.

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reminder-lock', () => {
  it('runs the work under the shared Web Lock of the extension', async () => {
    const request = vi.fn((_name: string, callback: () => Promise<number>) => callback());
    vi.stubGlobal('navigator', { locks: { request } });

    expect(await withReminderLock(browserLocks(), () => Promise.resolve(7))).toBe(7);
    expect(request).toHaveBeenCalledWith(REMINDER_LOCK, expect.any(Function));
    expect(REMINDER_LOCK).toBe('follow-up-reminders');
  });

  it('runs the work at once where the browser has no Web Locks', async () => {
    vi.stubGlobal('navigator', {});

    expect(await withReminderLock(browserLocks(), () => Promise.resolve('done'))).toBe('done');
  });
});
