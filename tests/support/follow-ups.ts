import { vi } from 'vitest';
import type { PermissionsApi } from '../../src/features/follow-ups/notification-permission';

// Shared helpers for the reminder tests. The fake browser of WXT has no `permissions` API, so the
// notification permission is a fake that remembers what was granted.

export interface FakePermissions extends PermissionsApi {
  readonly grant: () => void;
  readonly revoke: () => void;
}

/** A browser event with one method to fire it, for APIs the fake browser lacks. */
export interface FakeEvent<A extends unknown[]> {
  readonly addListener: (listener: (...args: A) => void) => void;
  readonly trigger: (...args: A) => Promise<void>;
}

export function fakeEvent<A extends unknown[]>(): FakeEvent<A> {
  let listeners: readonly ((...args: A) => void)[] = [];
  return {
    addListener: (listener) => {
      listeners = [...listeners, listener];
    },
    trigger: (...args) => {
      listeners.forEach((listener) => {
        listener(...args);
      });
      return Promise.resolve();
    },
  };
}

export function fakePermissions(granted: boolean): FakePermissions {
  let has = granted;
  return {
    contains: vi.fn(() => Promise.resolve(has)),
    request: vi.fn(() => {
      has = true;
      return Promise.resolve(true);
    }),
    grant: () => {
      has = true;
    },
    revoke: () => {
      has = false;
    },
  };
}
