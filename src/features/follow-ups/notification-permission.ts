// The optional `notifications` permission (D18, A26). It is declared in `optional_permissions` and
// asked for only when the user turns reminders on; without it the badge alone shows what is due.
// `requestNotificationPermission` must run in a click handler of an extension page: browsers grant
// optional permissions only during a user gesture, so call it before any other `await`.
import { browser, type Browser } from 'wxt/browser';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';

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

const NOTIFICATIONS: Browser.permissions.Permissions = {
  permissions: [NOTIFICATIONS_PERMISSION],
};

const PERMISSION_FAILED: PermissionRequestError = {
  code: 'permission-failed',
  messageKey: 'errors.followUps.permission',
};

function browserPermissions(): PermissionsApi {
  return {
    contains: (permissions) => browser.permissions.contains(permissions),
    request: (permissions) => browser.permissions.request(permissions),
  };
}

/** Whether notifications may be shown; false when the browser cannot tell. */
export async function hasNotificationPermission(
  api: PermissionsApi = browserPermissions(),
): Promise<boolean> {
  try {
    return await api.contains(NOTIFICATIONS);
  } catch {
    return false;
  }
}

/** Asks for the permission; the data is whether the user granted it. */
export async function requestNotificationPermission(
  api: PermissionsApi = browserPermissions(),
): Promise<Result<boolean, PermissionRequestError>> {
  try {
    return ok(await api.request(NOTIFICATIONS));
  } catch {
    return err(PERMISSION_FAILED);
  }
}
