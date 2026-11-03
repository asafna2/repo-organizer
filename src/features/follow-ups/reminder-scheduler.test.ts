import { describe, expect, it, vi } from 'vitest';
import type { Browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { fakeEvent, fakePermissions } from '../../../tests/support/follow-ups';
import { USER_NOW, testStoreDeps } from '../../../tests/support/user-data';
import type { Locale } from '@/shared/i18n/locale';
import { createLogger } from '@/shared/logger';
import { createFollowUpStore } from './follow-up-store';
import { createNotifier, SUMMARY_NOTIFICATION_ID } from './notifier';
import {
  ALARM_CHECK,
  ALARM_NEXT,
  CHECK_PERIOD_MINUTES,
  createReminderScheduler,
  registerFollowUpReminders,
} from './reminder-scheduler';

const testDb = setupTestDb();
const HOUR = 3_600_000;

function setup(granted = true) {
  const deps = testStoreDeps(testDb());
  const permissions = fakePermissions(granted);
  const logger = createLogger({ dev: false });
  const store = createFollowUpStore(testDb(), deps);
  const openDue = vi.fn(() => Promise.resolve());
  const permissionEvents = { onAdded: fakeEvent<[Browser.permissions.Permissions]>() };
  const notifier = createNotifier({
    ...{ db: testDb(), permissions, logger },
    notifications: () => fakeBrowser.notifications,
    locale: () => Promise.resolve<Locale>('en'),
  });
  const scheduler = createReminderScheduler({
    ...{ db: testDb(), store, notifier, logger, openDue, permissionEvents },
    ...{ alarms: fakeBrowser.alarms, clock: deps.clock, badge: fakeBrowser.action },
    notifications: () => fakeBrowser.notifications,
  });
  return { ...deps, store, scheduler, permissions, openDue, permissionEvents };
}

const notificationIds = () =>
  Object.keys(fakeBrowser.notifications.getAllCreateOptions()).toSorted();
const badge = () => fakeBrowser.action.getBadgeText({});

describe('ensureAlarms (D17, PRD 3.6)', () => {
  it('scans every 15 minutes and wakes once for the nearest coming follow-up', async () => {
    const { store, scheduler } = setup();
    await store.set(1, { dueAt: USER_NOW + 2 * HOUR });
    await store.set(2, { dueAt: USER_NOW + HOUR });
    await store.set(3, { dueAt: USER_NOW - HOUR });

    await scheduler.ensureAlarms();

    expect(await fakeBrowser.alarms.get(ALARM_CHECK)).toMatchObject({ periodInMinutes: 15 });
    expect(CHECK_PERIOD_MINUTES).toBe(15);
    expect(await fakeBrowser.alarms.get(ALARM_NEXT)).toMatchObject({
      scheduledTime: USER_NOW + HOUR,
    });
    expect((await fakeBrowser.alarms.get(ALARM_NEXT))?.periodInMinutes).toBeUndefined();
  });

  it('keeps an existing scan and drops the wake-up when nothing is ahead', async () => {
    const { scheduler } = setup();
    await fakeBrowser.alarms.create(ALARM_CHECK, { when: 42, periodInMinutes: 15 });
    await fakeBrowser.alarms.create(ALARM_NEXT, { when: USER_NOW + 5 });

    await scheduler.ensureAlarms();

    expect((await fakeBrowser.alarms.get(ALARM_CHECK))?.scheduledTime).toBe(42);
    expect(await fakeBrowser.alarms.get(ALARM_NEXT)).toBeUndefined();
  });
});

describe('catch-up after a "shutdown" (T5.05)', () => {
  it('notifies at the next start an item whose time passed while the browser was off', async () => {
    const { store, scheduler } = setup();
    await store.set(1, { dueAt: USER_NOW - 3 * HOUR, reason: 'Missed while closed' });
    await store.set(2, { dueAt: USER_NOW + HOUR });
    await fakeBrowser.alarms.clearAll();
    scheduler.register();

    await fakeBrowser.runtime.onStartup.trigger();
    await scheduler.idle();

    expect(notificationIds()).toEqual(['follow-up:1']);
    expect(await badge()).toBe('1');
    expect(await fakeBrowser.alarms.get(ALARM_CHECK)).toBeDefined();
    expect((await fakeBrowser.alarms.get(ALARM_NEXT))?.scheduledTime).toBe(USER_NOW + HOUR);
    expect(await store.get(1)).toMatchObject({ lastNotifiedAt: new Date(USER_NOW).toISOString() });
  });

  it('catches up on onInstalled too', async () => {
    const { store, scheduler } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    scheduler.register();

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'update' } as never);
    await scheduler.idle();

    expect(notificationIds()).toEqual(['follow-up:1']);
  });
});

describe('runCheck: exactly one notification per nextFireAt (T5.06)', () => {
  it('notifies once, and again only when a snooze moves the item', async () => {
    const { store, scheduler, clock } = setup();
    const create = vi.spyOn(fakeBrowser.notifications, 'create');
    await store.set(1, { dueAt: USER_NOW - HOUR });

    await scheduler.runCheck();
    await scheduler.runCheck();
    expect(create).toHaveBeenCalledTimes(1);

    await store.snooze(1, USER_NOW + HOUR);
    clock.set(USER_NOW + HOUR);
    const outcome = await scheduler.runCheck();

    expect(create).toHaveBeenCalledTimes(2);
    expect(outcome).toMatchObject({ due: 1, notify: { kind: 'items', notified: [1] } });
  });

  it('shows only the badge without the permission, and notifies once it is granted', async () => {
    const { store, scheduler, permissions } = setup(false);
    await store.set(1, { dueAt: USER_NOW - HOUR });
    await store.set(2, { dueAt: USER_NOW - 2 * HOUR });

    expect(await scheduler.runCheck()).toMatchObject({ due: 2, notify: { kind: 'badge-only' } });
    expect(notificationIds()).toEqual([]);
    expect(await badge()).toBe('2');

    permissions.grant();
    await scheduler.runCheck();
    expect(notificationIds()).toEqual(['follow-up:1', 'follow-up:2']);
  });

  it('does not mark an item whose date changed while its notification showed (review L2)', async () => {
    const deps = testStoreDeps(testDb());
    const store = createFollowUpStore(testDb(), deps);
    await store.set(1, { dueAt: USER_NOW - HOUR });
    const scheduler = createReminderScheduler({
      ...{ db: testDb(), store, alarms: fakeBrowser.alarms, clock: deps.clock },
      ...{ badge: fakeBrowser.action, logger: createLogger({ dev: false }) },
      notifier: {
        notify: async (items) => {
          // A tab sets another past date while the operating system shows the notification.
          await store.set(1, { dueAt: USER_NOW - 2 * HOUR });
          return { kind: 'items', notified: items.map((item) => item.repoId) };
        },
      },
      notifications: () => undefined,
    });

    await scheduler.runCheck();

    expect(await store.get(1)).toMatchObject({ lastNotifiedAt: null });
    expect((await store.dueForNotification(USER_NOW)).map((item) => item.repoId)).toEqual([1]);
  });

  it('gives more than three due items one summary notification', async () => {
    const { store, scheduler } = setup();
    for (const repoId of [1, 2, 3, 4]) {
      await store.set(repoId, { dueAt: USER_NOW - repoId * HOUR });
    }

    await scheduler.runCheck();

    expect(notificationIds()).toEqual([SUMMARY_NOTIFICATION_ID]);
    expect(await badge()).toBe('4');
    expect(await store.dueForNotification(USER_NOW)).toEqual([]);
  });
});

describe('register: alarms, clicks and the permission', () => {
  it('checks on its own alarms and ignores the others', async () => {
    const { store, scheduler } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    scheduler.register();
    await scheduler.idle();

    const fired = (name: string) => ({
      name,
      scheduledTime: USER_NOW,
      persistAcrossSessions: false,
    });
    await fakeBrowser.alarms.onAlarm.trigger(fired('sync:full'));
    await scheduler.idle();
    expect(notificationIds()).toEqual([]);

    await fakeBrowser.alarms.onAlarm.trigger(fired(ALARM_NEXT));
    await scheduler.idle();
    expect(notificationIds()).toEqual(['follow-up:1']);
  });

  it('opens the follow-up view on a click on its notification, and closes it', async () => {
    const { scheduler, openDue } = setup();
    scheduler.register();
    await fakeBrowser.notifications.create('follow-up:1', {
      type: 'basic',
      iconUrl: '',
      title: '',
      message: '',
    });

    await fakeBrowser.notifications.onClicked.trigger('other:1');
    await fakeBrowser.notifications.onClicked.trigger('follow-up:1');
    await scheduler.idle();

    expect(openDue).toHaveBeenCalledTimes(1);
    expect(notificationIds()).toEqual([]);
  });

  it('checks right away when the notifications permission is granted', async () => {
    const { store, scheduler, permissions, permissionEvents } = setup(false);
    await store.set(1, { dueAt: USER_NOW - HOUR });
    scheduler.register();
    await scheduler.idle();

    permissions.grant();
    await permissionEvents.onAdded.trigger({ permissions: ['notifications'] });
    await scheduler.idle();

    expect(notificationIds()).toEqual(['follow-up:1']);
  });
});

describe('refresh: after an edit in the dashboard', () => {
  it('updates the badge and the wake-up, and notifies nothing', async () => {
    const { store, scheduler } = setup();
    await store.set(1, { dueAt: USER_NOW - HOUR });
    await store.set(2, { dueAt: USER_NOW + HOUR });
    await scheduler.refresh();
    expect(await badge()).toBe('1');

    await store.snooze(1, USER_NOW + 30 * 60_000);
    await scheduler.refresh();

    expect(await badge()).toBe('');
    expect((await fakeBrowser.alarms.get(ALARM_NEXT))?.scheduledTime).toBe(USER_NOW + 30 * 60_000);
    expect(notificationIds()).toEqual([]);
  });
});

describe('one reminder task at a time across the worker and the pages (review L1)', () => {
  /** The Web Locks API as the scheduler uses it. */
  interface Locks {
    request<T>(name: string, callback: () => Promise<T>): Promise<T>;
  }

  /** One lock for every context, as `navigator.locks` is for the extension's origin. */
  function sharedLocks() {
    let tail: Promise<unknown> = Promise.resolve();
    const names = vi.fn<(name: string) => void>();
    const locks: Locks = {
      request: (name, callback) => {
        names(name);
        const run = tail.then(callback);
        tail = run.catch(() => undefined);
        return run;
      },
    };
    return { locks, names };
  }

  it('runs a refresh of a page only after the check that holds the lock in the worker', async () => {
    const deps = testStoreDeps(testDb());
    const store = createFollowUpStore(testDb(), deps);
    await store.set(1, { dueAt: USER_NOW - HOUR });
    const { locks, names } = sharedLocks();
    let open: () => void = () => undefined;
    const shown = new Promise<void>((resolve) => {
      open = resolve;
    });
    const base = { db: testDb(), store, alarms: fakeBrowser.alarms, clock: deps.clock, locks };
    const quiet = { logger: createLogger({ dev: false }), notifications: () => undefined };
    const worker = createReminderScheduler({
      ...{ ...base, ...quiet, badge: fakeBrowser.action },
      notifier: {
        notify: async () => {
          await shown;
          return { kind: 'badge-only' };
        },
      },
    });
    const pageBadge = {
      setBadgeText: vi.fn(() => Promise.resolve()),
      setBadgeBackgroundColor: vi.fn(() => Promise.resolve()),
    };
    const page = createReminderScheduler({ ...base, ...quiet, badge: pageBadge });

    const check = worker.runCheck();
    const refresh = page.refresh();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(pageBadge.setBadgeText).not.toHaveBeenCalled();

    open();
    await Promise.all([check, refresh]);
    expect(pageBadge.setBadgeText).toHaveBeenCalledWith({ text: '1' });
    expect(names.mock.calls).toEqual([['follow-up-reminders'], ['follow-up-reminders']]);
  });
});

describe('registerFollowUpReminders', () => {
  it('is the one call for the background: listeners and alarms in place', async () => {
    const deps = testStoreDeps(testDb());
    const store = createFollowUpStore(testDb(), deps);
    await store.set(1, { dueAt: USER_NOW + HOUR });
    const scheduler = registerFollowUpReminders({
      ...{ db: testDb(), store, alarms: fakeBrowser.alarms, clock: deps.clock },
      ...{ badge: fakeBrowser.action, logger: createLogger({ dev: false }) },
      notifier: { notify: () => Promise.resolve({ kind: 'nothing-due' as const }) },
      notifications: () => undefined,
    });

    await scheduler.idle();

    expect(await fakeBrowser.alarms.get(ALARM_CHECK)).toBeDefined();
    expect((await fakeBrowser.alarms.get(ALARM_NEXT))?.scheduledTime).toBe(USER_NOW + HOUR);
  });
});
