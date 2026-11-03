// The reminder scheduler (PRD 3.6, D17, T5.05).
import type { Browser } from 'wxt/browser';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { BadgeApi } from './badge';
import type { FollowUpStore } from './follow-up-store';
import type { NotificationsApi, Notifier, NotifyOutcome } from './notifier';

export const ALARM_CHECK = 'followups:check';
export const ALARM_NEXT = 'followups:next';
export const CHECK_PERIOD_MINUTES = 15;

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
  readonly badge?: BadgeApi;
  readonly notifications?: () => ReminderNotificationsApi | undefined;
  readonly permissionEvents?: PermissionEvents;
  readonly openDue?: () => Promise<void>;
}

export interface CheckOutcome {
  /** How many open follow-ups are due now: the badge. */
  readonly due: number;
  readonly notify: NotifyOutcome;
  /** When `followups:next` fires next, or null. */
  readonly nextAt: number | null;
}

export interface ReminderScheduler {
  readonly ensureAlarms: () => Promise<void>;
  readonly runCheck: () => Promise<CheckOutcome>;
  readonly refresh: () => Promise<void>;
  readonly register: () => void;
  readonly idle: () => Promise<void>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const createReminderScheduler: (deps?: ReminderDeps) => ReminderScheduler = notImplemented;

export const registerFollowUpReminders: (deps?: ReminderDeps) => ReminderScheduler = notImplemented;
