// The reminder scheduler (PRD 3.6, D17, T5.05). Two alarms and no alarm per repository (A32):
// `followups:check` scans every 15 minutes, and the one-shot `followups:next` wakes the worker at
// the nearest coming `nextFireAt`, for accuracy. Alarms may not survive a restart (A1), so they
// are ensured whenever the worker starts and on onStartup and onInstalled, which also run the
// catch-up: every open item with `nextFireAt <= now` not notified since then notifies now. A check
// notifies (notifier.ts), marks what it showed, sets the badge to the due count and moves
// `followups:next`; `refresh` (for the dashboard, after an edit) does the last two only. All work
// runs one task at a time, so two alarms firing together cannot notify an item twice, and the
// checks, refreshes and alarm updates of the worker and of every tab take one shared Web Lock
// (reminder-lock.ts, review L1), so they never interleave either.
import { browser, type Browser } from 'wxt/browser';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { openDashboard } from '@/shared/navigation/open-dashboard';
import { systemClock, type Clock } from '@/shared/time/clock';
import type { FollowUp } from '@/shared/db/types';
import { showDueBadge, type BadgeApi } from './badge';
import { createFollowUpStore, type FollowUpStore, type ShownReminder } from './follow-up-store';
import { NOTIFICATIONS_PERMISSION } from './notification-permission';
import { browserLocks, withReminderLock, type ReminderLocks } from './reminder-lock';
import {
  createNotifier,
  isFollowUpNotification,
  type NotificationsApi,
  type Notifier,
  type NotifyOutcome,
} from './notifier';

export const ALARM_CHECK = 'followups:check';
export const ALARM_NEXT = 'followups:next';
export const CHECK_PERIOD_MINUTES = 15;
/** The dashboard route of the follow-up view, opened by a click on a reminder. */
export const DUE_ROUTE = '#/due';

export interface ReminderAlarmInfo {
  readonly name: string;
  readonly scheduledTime: number;
  readonly periodInMinutes?: number;
}

/** The part of `browser.alarms` the scheduler uses. */
export interface ReminderAlarmsApi {
  create(name: string, info: Browser.alarms.AlarmCreateInfo): Promise<void>;
  get(name: string): Promise<ReminderAlarmInfo | undefined>;
  clear(name: string): Promise<boolean>;
}

interface ListenerEvent<A extends unknown[]> {
  addListener(listener: (...args: A) => void): void;
}

/** Notifications with the click event the scheduler listens to. */
export interface ReminderNotificationsApi extends NotificationsApi {
  readonly onClicked: ListenerEvent<[notificationId: string]>;
}

export interface PermissionEvents {
  readonly onAdded: ListenerEvent<[permissions: Browser.permissions.Permissions]>;
}

export interface ReminderDeps {
  readonly db?: RepoOrganizerDb;
  readonly store?: FollowUpStore;
  readonly alarms?: ReminderAlarmsApi;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly notifier?: Notifier;
  /** `browser.action` by default. */
  readonly badge?: BadgeApi;
  /** Read when needed: Chromium has the API only while the permission is granted. */
  readonly notifications?: () => ReminderNotificationsApi | undefined;
  readonly permissionEvents?: PermissionEvents;
  /** Opens the follow-up view; `openDashboard('#/due')` by default. */
  readonly openDue?: () => Promise<void>;
  /** The lock shared with the other contexts; `navigator.locks` by default. */
  readonly locks?: ReminderLocks;
}

export interface CheckOutcome {
  /** How many open follow-ups are due now: the badge. */
  readonly due: number;
  readonly notify: NotifyOutcome;
  /** When `followups:next` fires next, or null. */
  readonly nextAt: number | null;
}

export interface ReminderScheduler {
  /** The 15-minute scan and the wake-up for the nearest coming item. */
  readonly ensureAlarms: () => Promise<void>;
  /** Notifies the due items not notified yet, then sets the badge and the wake-up. */
  readonly runCheck: () => Promise<CheckOutcome>;
  /** Sets the badge and the wake-up only: call it after the user changes a follow-up. */
  readonly refresh: () => Promise<void>;
  /** Adds the browser event listeners and ensures the alarms; call once, synchronously. */
  readonly register: () => void;
  /** Settles when the work queued so far has finished. */
  readonly idle: () => Promise<void>;
}

interface Context {
  readonly store: FollowUpStore;
  readonly alarms: ReminderAlarmsApi;
  readonly clock: Clock;
  readonly log: Logger;
  readonly notifier: Notifier;
  readonly badge: BadgeApi | undefined;
  readonly notifications: () => ReminderNotificationsApi | undefined;
  readonly permissionEvents: PermissionEvents | undefined;
  readonly openDue: () => Promise<void>;
  readonly locks: ReminderLocks;
}

function browserNotifications(): ReminderNotificationsApi | undefined {
  return (browser as { readonly notifications?: ReminderNotificationsApi }).notifications;
}

function browserPermissionEvents(): PermissionEvents | undefined {
  return (browser as { readonly permissions?: PermissionEvents }).permissions;
}

function toContext(deps: ReminderDeps): Context {
  const db = deps.db ?? getDb();
  const clock = deps.clock ?? systemClock;
  const log = deps.logger ?? sharedLogger;
  return {
    store: deps.store ?? createFollowUpStore(db, { clock, logger: log }),
    alarms: deps.alarms ?? browser.alarms,
    clock,
    log,
    notifier: deps.notifier ?? createNotifier({ db, logger: log }),
    badge: deps.badge,
    notifications: deps.notifications ?? browserNotifications,
    permissionEvents: deps.permissionEvents ?? browserPermissionEvents(),
    openDue: deps.openDue ?? (() => openDashboard(DUE_ROUTE)),
    locks: deps.locks ?? browserLocks(),
  };
}

async function ensureCheckAlarm(alarms: ReminderAlarmsApi): Promise<void> {
  const existing = await alarms.get(ALARM_CHECK);
  if (existing?.periodInMinutes !== CHECK_PERIOD_MINUTES) {
    await alarms.create(ALARM_CHECK, {
      delayInMinutes: CHECK_PERIOD_MINUTES,
      periodInMinutes: CHECK_PERIOD_MINUTES,
    });
  }
}

/** Points `followups:next` at the nearest `nextFireAt` after `now`, or clears it. */
async function scheduleNext(ctx: Context, now: number): Promise<number | null> {
  const next = await ctx.store.nextFireAfter(now);
  if (next === null) {
    await ctx.alarms.clear(ALARM_NEXT);
    return null;
  }
  if ((await ctx.alarms.get(ALARM_NEXT))?.scheduledTime !== next) {
    await ctx.alarms.create(ALARM_NEXT, { when: next });
  }
  return next;
}

function ensureAlarms(ctx: Context): Promise<void> {
  return withReminderLock(ctx.locks, async () => {
    await ensureCheckAlarm(ctx.alarms);
    await scheduleNext(ctx, ctx.clock.now());
  });
}

/** The shown items with the fire time they were shown for (review L2). */
function shownReminders(
  due: readonly FollowUp[],
  notified: readonly number[],
): readonly ShownReminder[] {
  const shown: ReadonlySet<number> = new Set(notified);
  return due.flatMap(({ repoId, nextFireAt }) =>
    nextFireAt !== null && shown.has(repoId) ? [{ repoId, nextFireAt }] : [],
  );
}

/** A check under the shared lock; "now" is read once the lock is held. */
function runCheck(ctx: Context): Promise<CheckOutcome> {
  return withReminderLock(ctx.locks, () => check(ctx));
}

async function check(ctx: Context): Promise<CheckOutcome> {
  const now = ctx.clock.now();
  const items = await ctx.store.dueForNotification(now);
  const notify = await ctx.notifier.notify(items);
  if ((notify.kind === 'items' || notify.kind === 'summary') && notify.notified.length > 0) {
    const marked = await ctx.store.markNotified(shownReminders(items, notify.notified), now);
    if (!marked.success) {
      ctx.log.warn('Shown reminders could not be marked as notified.');
    }
  }
  const due = await ctx.store.countDue(now);
  await showDueBadge(due, ctx.badge);
  return { due, notify, nextAt: await scheduleNext(ctx, now) };
}

function refresh(ctx: Context): Promise<void> {
  return withReminderLock(ctx.locks, async () => {
    const now = ctx.clock.now();
    await showDueBadge(await ctx.store.countDue(now), ctx.badge);
    await scheduleNext(ctx, now);
  });
}

/** Runs work one task at a time; a failed task is logged and does not stop the next. */
function serialQueue(log: Logger) {
  let tail: Promise<void> = Promise.resolve();
  return {
    run: <T>(work: () => Promise<T>): Promise<T> => {
      const result = tail.then(work);
      tail = result.then(
        () => undefined,
        () => {
          log.error('A reminder task failed.');
        },
      );
      return result;
    },
    idle: (): Promise<void> => tail,
  };
}

type Later = (work: () => Promise<unknown>) => void;

/** Adds the click listener once the notifications API exists (it may appear with the permission). */
function clickListener(ctx: Context, later: Later): () => void {
  let listening = false;
  return () => {
    const api = ctx.notifications();
    if (listening || api === undefined) {
      return;
    }
    listening = true;
    api.onClicked.addListener((id) => {
      if (isFollowUpNotification(id)) {
        later(async () => {
          await ctx.openDue();
          await api.clear(id);
        });
      }
    });
  };
}

function register(ctx: Context, later: Later): void {
  const startup = () =>
    later(async () => {
      await ensureAlarms(ctx);
      await runCheck(ctx);
    });
  browser.runtime.onInstalled.addListener(startup);
  browser.runtime.onStartup.addListener(startup);
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_CHECK || alarm.name === ALARM_NEXT) {
      later(() => runCheck(ctx));
    }
  });
  const listenToClicks = clickListener(ctx, later);
  listenToClicks();
  listenToGrants(ctx, () => {
    listenToClicks();
    later(() => runCheck(ctx));
  });
  later(() => ensureAlarms(ctx));
}

/** Runs `onGranted` when the notifications permission is granted; skipped where unsupported. */
function listenToGrants(ctx: Context, onGranted: () => void): void {
  try {
    ctx.permissionEvents?.onAdded.addListener((added) => {
      if (added.permissions?.includes(NOTIFICATIONS_PERMISSION) === true) {
        onGranted();
      }
    });
  } catch {
    ctx.log.info('This browser does not report granted permissions.');
  }
}

export function createReminderScheduler(deps: ReminderDeps = {}): ReminderScheduler {
  const ctx = toContext(deps);
  const queue = serialQueue(ctx.log);
  const later: Later = (work) => {
    queue.run(work).catch(() => undefined);
  };
  return {
    ensureAlarms: () => queue.run(() => ensureAlarms(ctx)),
    runCheck: () => queue.run(() => runCheck(ctx)),
    refresh: () => queue.run(() => refresh(ctx)),
    register: () => {
      register(ctx, later);
    },
    idle: queue.idle,
  };
}

/** The one call for the background (T5.05): a scheduler with its listeners registered. */
export function registerFollowUpReminders(deps: ReminderDeps = {}): ReminderScheduler {
  const scheduler = createReminderScheduler(deps);
  scheduler.register();
  return scheduler;
}
