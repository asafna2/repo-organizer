// Reminder notifications (PRD 3.6, T5.06).
import type { Browser } from 'wxt/browser';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FollowUp } from '@/shared/db/types';
import type { Locale } from '@/shared/i18n/locale';
import type { Logger } from '@/shared/logger';
import type { PermissionsApi } from './notification-permission';

/** Up to this many due items notify one by one; more give one summary. */
export const SUMMARY_THRESHOLD = 3;
export const FOLLOW_UP_NOTIFICATION_PREFIX = 'follow-up:';
export const SUMMARY_NOTIFICATION_ID = 'follow-up:summary';

/** The part of `browser.notifications` the notifier uses. */
export interface NotificationsApi {
  create(id: string, options: Browser.notifications.NotificationCreateOptions): Promise<string>;
  clear(id: string): Promise<boolean>;
}

export interface NotifierDeps {
  readonly db?: RepoOrganizerDb;
  /** Read at each call: Chromium has the API only while the permission is granted. */
  readonly notifications?: () => NotificationsApi | undefined;
  readonly permissions?: PermissionsApi;
  readonly locale?: () => Promise<Locale>;
  readonly iconUrl?: string;
  readonly logger?: Logger;
}

export type NotifyOutcome =
  | { readonly kind: 'nothing-due' }
  | { readonly kind: 'badge-only' }
  | { readonly kind: 'items' | 'summary'; readonly notified: readonly number[] };

export interface Notifier {
  readonly notify: (items: readonly FollowUp[]) => Promise<NotifyOutcome>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const followUpNotificationId: (repoId: number) => string = notImplemented;

export const isFollowUpNotification: (id: string) => boolean = notImplemented;

export const createNotifier: (deps?: NotifierDeps) => Notifier = notImplemented;
