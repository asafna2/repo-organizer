// T5.07, PRD 3.6, D18: whether a due follow-up can show a notification. The `notifications`
// permission is optional and asked for only when the user turns reminders on, with the button
// here. Without it the badge on the extension icon alone tells what is due, and this says so.
// Browsers grant an optional permission only during a user gesture, so the request is the first
// thing the click does (requestNotificationPermission before any other await). The outcome of a
// request is said in a status region that is on the page from the start, and a grant, which takes
// the button away, moves the focus to the heading the parent gives, never to <body> (review M2).
// A grant made in one notice reaches the other notices of the page (grant-channel.ts, L5).
import { useEffect, useState, type ReactElement, type RefObject } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { announceNotificationsGranted, onNotificationsGranted } from './grant-channel';
import {
  hasNotificationPermission,
  requestNotificationPermission,
  type PermissionsApi,
} from './notification-permission';

export interface ReminderNoticeProps {
  /** `browser.permissions` by default. */
  readonly permissions?: PermissionsApi;
  /** Takes the focus when a grant takes the button away: the heading of the section or view. */
  readonly focusAfterGrant?: RefObject<HTMLElement | null>;
}

type Permission = 'unknown' | 'granted' | 'missing' | 'declined';

const BUTTON =
  'min-h-11 cursor-pointer self-start border-2 border-frame bg-bg px-4 font-bold text-ink';

function NoticeBody(props: {
  readonly state: Permission;
  readonly error: MessageKey | null;
  readonly onEnable: () => void;
}): ReactElement | null {
  const { t } = useT();
  const { state, error } = props;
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
      <button type="button" onClick={props.onEnable} className={BUTTON}>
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

/** The permission as the page knows it: read once, then told by any notice's grant (L5). */
function usePermission(permissions: PermissionsApi | undefined) {
  const [state, setState] = useState<Permission>('unknown');
  useEffect(() => {
    let live = true;
    void hasNotificationPermission(permissions).then((granted) => {
      if (live) {
        setState((known) => (known === 'unknown' ? (granted ? 'granted' : 'missing') : known));
      }
    });
    const stop = onNotificationsGranted(() => {
      setState('granted');
    });
    return () => {
      live = false;
      stop();
    };
  }, [permissions]);
  return [state, setState] as const;
}

export function ReminderNotice({
  permissions,
  focusAfterGrant,
}: ReminderNoticeProps): ReactElement {
  const { t } = useT();
  const [state, setState] = usePermission(permissions);
  const [error, setError] = useState<MessageKey | null>(null);
  const [outcome, setOutcome] = useState<MessageKey | null>(null);
  const enable = async (): Promise<void> => {
    const result = await requestNotificationPermission(permissions);
    setError(result.success ? null : result.error.messageKey);
    if (result.success) {
      setState(result.data ? 'granted' : 'declined');
      setOutcome(result.data ? 'followUps.reminders.on' : 'followUps.reminders.declined');
      if (result.data) {
        announceNotificationsGranted();
        focusAfterGrant?.current?.focus();
      }
    }
  };
  return (
    <>
      <NoticeBody
        state={state}
        error={error}
        onEnable={() => {
          void enable();
        }}
      />
      <p role="status" className="sr-only">
        {outcome === null ? '' : t(outcome)}
      </p>
    </>
  );
}
