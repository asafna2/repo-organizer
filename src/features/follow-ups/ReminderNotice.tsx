// T5.07, PRD 3.6, D18: whether a due follow-up can show a notification. The `notifications`
// permission is optional and asked for only when the user turns reminders on, with the button
// here. Without it the badge on the extension icon alone tells what is due, and this says so.
// Browsers grant an optional permission only during a user gesture, so the request is the first
// thing the click does (requestNotificationPermission before any other await).
import { useEffect, useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import {
  hasNotificationPermission,
  requestNotificationPermission,
  type PermissionsApi,
} from './notification-permission';

export interface ReminderNoticeProps {
  /** `browser.permissions` by default. */
  readonly permissions?: PermissionsApi;
}

type Permission = 'unknown' | 'granted' | 'missing' | 'declined';

const BUTTON =
  'min-h-11 cursor-pointer self-start border-2 border-frame bg-bg px-4 font-bold text-ink';

export function ReminderNotice({ permissions }: ReminderNoticeProps): ReactElement | null {
  const { t } = useT();
  const [state, setState] = useState<Permission>('unknown');
  const [error, setError] = useState<MessageKey | null>(null);
  useEffect(() => {
    let live = true;
    void hasNotificationPermission(permissions).then((granted) => {
      if (live) {
        setState(granted ? 'granted' : 'missing');
      }
    });
    return () => {
      live = false;
    };
  }, [permissions]);
  const enable = async (): Promise<void> => {
    const result = await requestNotificationPermission(permissions);
    setError(result.success ? null : result.error.messageKey);
    if (result.success) {
      setState(result.data ? 'granted' : 'declined');
    }
  };
  if (state === 'unknown') {
    return null;
  }
  if (state === 'granted') {
    return <p className="text-sm text-ink2">{t('followUps.reminders.on')}</p>;
  }
  return (
    <div className="flex flex-col gap-2 border-[1.5px] border-dashed border-frame px-3.5 py-3">
      <p className="text-sm">
        {t(state === 'declined' ? 'followUps.reminders.declined' : 'followUps.reminders.badgeOnly')}
      </p>
      <button
        type="button"
        onClick={() => {
          void enable();
        }}
        className={BUTTON}
      >
        {t('followUps.reminders.enable')}
      </button>
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {t(error)}
        </p>
      )}
    </div>
  );
}
