// T5.07: whether reminders can notify (stub until the implementation).
import type { ReactElement } from 'react';
import type { PermissionsApi } from './notification-permission';

export interface ReminderNoticeProps {
  /** `browser.permissions` by default. */
  readonly permissions?: PermissionsApi;
}

export function ReminderNotice(props: ReminderNoticeProps): ReactElement | null {
  throw new Error(`not implemented: ${typeof props.permissions}`);
}
