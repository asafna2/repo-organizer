// D62, R14 (Alerts.dc.html): the alerts above the library when the backup is at risk (the rules
// are in backup-alerts.ts), each with the one action that helps: renewing the token, turning the
// backup on in the settings (also, review round 2 M3, for a backup that waits for a device that
// gained records), or (review F2) restoring the backup that waits on GitHub. They take
// the place of the token banner, which still shows while the backup is off, now leading to
// renewing the token too. R9: a profile connected before the token's expiry was read learns it
// here, once.
import type { ReactElement, ReactNode } from 'react';
import { useExpiryBackfill } from '@/features/auth/expiry-backfill';
import { TokenInvalidBanner } from '@/features/auth/TokenInvalidBanner';
import { useAuthStatus } from '@/features/auth/use-auth-status';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import type { GistStatusState } from '@/features/gist-ui/use-gist-status';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { formatDayMonthTime } from '@/shared/time/day-month';
import { systemTimeZone } from '@/shared/time/zoned-time';
import { backupAlerts, corpusRefusedAt, type BackupAlert } from './backup-alerts';
import { tokenFactOf } from './landing';
import { RENEW_ROUTE } from './restore-routes';
import { useLanding } from './use-landing';

const SETTINGS_ROUTE = '/settings';
const RESTORE_ROUTE = '/onboarding';

interface BannerProps {
  readonly role: 'alert' | 'status';
  readonly title: string;
  readonly danger?: boolean;
  readonly children: ReactNode;
  readonly action: MessageKey;
  readonly onAction: () => void;
}

/** The frame of the token banner (TokenInvalidBanner), for the alerts of the backup. */
function Banner(props: BannerProps): ReactElement {
  const { t } = useT();
  return (
    <div
      role={props.role}
      className="flex flex-wrap items-center gap-3 border-2 border-frame bg-soft p-4"
    >
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
        <p className={props.danger === true ? 'font-bold text-danger' : 'font-bold'}>
          {props.title}
        </p>
        <p>{props.children}</p>
      </div>
      <button
        type="button"
        onClick={props.onAction}
        className="min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv"
      >
        {t(props.action)}
      </button>
    </div>
  );
}

/** The renewal alerts: the backup stopped, or the token expires soon. */
function RenewBanner(props: {
  readonly alert: Extract<BackupAlert, { kind: 'stopped' | 'expiring' }>;
  readonly onRenew: () => void;
}): ReactElement {
  const { t, locale } = useT();
  const { alert, onRenew } = props;
  if (alert.kind === 'stopped') {
    const time = alert.since === null ? null : formatDayMonthTime(alert.since, locale);
    return (
      <Banner
        role="alert"
        danger
        title={t('restore.alert.stopped')}
        action="restore.alert.renew"
        onAction={onRenew}
      >
        {time === null ? t('restore.alert.stoppedBody') : t('restore.alert.stoppedSince', { time })}
      </Banner>
    );
  }
  const title =
    alert.days === 0
      ? t('restore.alert.expiresToday')
      : t('restore.alert.expiring', { count: alert.days });
  return (
    <Banner role="status" title={title} action="restore.alert.renew" onAction={onRenew}>
      {t('restore.alert.expiringBody')}
    </Banner>
  );
}

type OffKind = Extract<BackupAlert['kind'], 'off' | 'waiting' | 'waitingMerge'>;

interface OffView {
  readonly title: MessageKey;
  readonly body: MessageKey;
  readonly action: MessageKey;
  readonly route: string;
}

const OFF_VIEWS: Readonly<Record<OffKind, OffView>> = {
  off: {
    title: 'restore.alert.off',
    body: 'restore.alert.offBody',
    action: 'restore.alert.turnOn',
    route: SETTINGS_ROUTE,
  },
  waiting: {
    title: 'restore.alert.waiting',
    body: 'restore.alert.waitingBody',
    action: 'restore.alert.restore',
    route: RESTORE_ROUTE,
  },
  waitingMerge: {
    title: 'restore.alert.waiting',
    body: 'restore.alert.waitingBodyMerge',
    action: 'restore.alert.turnOn',
    route: SETTINGS_ROUTE,
  },
};

/** The backup off after a failure, or (review F2, round 2 M3) waiting on GitHub for this device. */
function OffBanner(props: {
  readonly kind: OffKind;
  readonly onNavigate: (route: string) => void;
}): ReactElement {
  const { t } = useT();
  const view = OFF_VIEWS[props.kind];
  return (
    <Banner
      role="status"
      title={t(view.title)}
      action={view.action}
      onAction={() => {
        props.onNavigate(view.route);
      }}
    >
      {t(view.body)}
    </Banner>
  );
}

function AlertView(props: {
  readonly alert: BackupAlert;
  readonly onNavigate: (route: string) => void;
}): ReactElement {
  const { alert, onNavigate } = props;
  const renew = () => {
    onNavigate(RENEW_ROUTE);
  };
  if (alert.kind === 'refused') {
    return <TokenInvalidBanner onReconnect={renew} />;
  }
  if (alert.kind === 'stopped' || alert.kind === 'expiring') {
    return <RenewBanner alert={alert} onRenew={renew} />;
  }
  return <OffBanner kind={alert.kind} onNavigate={onNavigate} />;
}

export interface BackupAlertsProps {
  readonly sync: SyncStatusState;
  /** The Gist sync's state, which the library's banners share (review F7). */
  readonly gist: GistStatusState;
  readonly now: number;
  readonly onNavigate: (route: string) => void;
}

export function BackupAlerts({ sync, gist, now, onNavigate }: BackupAlertsProps): ReactElement {
  const auth = useAuthStatus();
  const { profile } = auth;
  const landing = useLanding(tokenFactOf(auth.status, auth.lost), gist);
  useExpiryBackfill(profile);
  const alerts = backupAlerts({
    authFailedAt: corpusRefusedAt(sync.status),
    verifiedAt: auth.status === 'loading' ? undefined : (profile?.verifiedAt ?? null),
    gist: gist.status,
    gistLoading: gist.status === null && gist.error === null,
    expiresAt: profile?.expiresAt,
    landing,
    now,
    timeZone: systemTimeZone(),
  });
  return (
    <>
      {alerts.map((alert) => (
        <AlertView key={alert.kind} alert={alert} onNavigate={onNavigate} />
      ))}
    </>
  );
}
