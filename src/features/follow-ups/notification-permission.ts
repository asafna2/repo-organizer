// The optional `notifications` permission (D18, A26).
import type { Browser } from 'wxt/browser';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';

export const NOTIFICATIONS_PERMISSION = 'notifications';

/** The part of `browser.permissions` the reminders use. */
export interface PermissionsApi {
  readonly contains: (permissions: Browser.permissions.Permissions) => Promise<boolean>;
  readonly request: (permissions: Browser.permissions.Permissions) => Promise<boolean>;
}

export interface PermissionRequestError {
  readonly code: 'permission-failed';
  readonly messageKey: MessageKey;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const hasNotificationPermission: (api?: PermissionsApi) => Promise<boolean> = notImplemented;

export const requestNotificationPermission: (
  api?: PermissionsApi,
) => Promise<Result<boolean, PermissionRequestError>> = notImplemented;
