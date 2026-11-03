import { describe, expect, it, vi } from 'vitest';
import { fakePermissions } from '../../../tests/support/follow-ups';
import {
  NOTIFICATIONS_PERMISSION,
  hasNotificationPermission,
  requestNotificationPermission,
  type PermissionsApi,
} from './notification-permission';

const failing: PermissionsApi = {
  contains: vi.fn(() => Promise.reject(new Error('unavailable'))),
  request: vi.fn(() => Promise.reject(new Error('not in optional_permissions'))),
};

describe('the optional notifications permission (D18, A26)', () => {
  it('asks only for notifications', async () => {
    const permissions = fakePermissions(false);

    expect(await hasNotificationPermission(permissions)).toBe(false);
    expect(permissions.contains).toHaveBeenCalledWith({ permissions: [NOTIFICATIONS_PERMISSION] });
    expect(NOTIFICATIONS_PERMISSION).toBe('notifications');
  });

  it('requests it, and reports whether the user granted it', async () => {
    const permissions = fakePermissions(false);
    const denied: PermissionsApi = { ...permissions, request: vi.fn(() => Promise.resolve(false)) };

    expect(await requestNotificationPermission(permissions)).toEqual({ success: true, data: true });
    expect(permissions.request).toHaveBeenCalledWith({ permissions: ['notifications'] });
    expect(await hasNotificationPermission(permissions)).toBe(true);
    expect(await requestNotificationPermission(denied)).toEqual({ success: true, data: false });
  });

  it('treats a failing check as no permission and a failing request as a typed error', async () => {
    expect(await hasNotificationPermission(failing)).toBe(false);
    expect(await requestNotificationPermission(failing)).toEqual({
      success: false,
      error: { code: 'permission-failed', messageKey: 'errors.followUps.permission' },
    });
  });
});

describe('the permission on browser.permissions', () => {
  it('reads it from the browser when no API is passed, and fails safe where it is missing', async () => {
    // The fake browser has no permissions API: it throws, like a browser without it.
    expect(await hasNotificationPermission()).toBe(false);
    expect(await requestNotificationPermission()).toMatchObject({
      success: false,
      error: { code: 'permission-failed' },
    });
  });
});
