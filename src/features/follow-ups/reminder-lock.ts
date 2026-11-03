// One reminder task at a time across the extension's contexts (Phase 5 review L1). Each dashboard
// tab has its own reminder scheduler and the worker has another, and each runs its work one task
// at a time. Across them, the checks, the refreshes and the alarm updates take one Web Lock of the
// extension's origin, so a tab's refresh cannot interleave with the worker's check and leave a
// stale badge or wake-up. Where the API is missing (an old browser, jsdom), the work runs at once.

/** The name of the lock every context takes for the reminder work. */
export const REMINDER_LOCK = 'follow-up-reminders';

/** The part of the Web Locks API (`navigator.locks`) the reminders use. */
export interface ReminderLocks {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

const DIRECT: ReminderLocks = { request: (_name, callback) => callback() };

/** `navigator.locks` of this context, or a direct call where the browser has none. */
export function browserLocks(): ReminderLocks {
  const { navigator } = globalThis as { readonly navigator?: { readonly locks?: LockManager } };
  const locks = navigator?.locks;
  return locks === undefined
    ? DIRECT
    : { request: async (name, callback) => locks.request(name, callback) };
}

/** Runs `work` while this context holds the reminders' lock. */
export function withReminderLock<T>(locks: ReminderLocks, work: () => Promise<T>): Promise<T> {
  return locks.request(REMINDER_LOCK, work);
}
