// D62, R14 (Alerts.dc.html): which alerts the library shows when the backup is at risk.
// - `stopped`: GitHub refuses the token (the corpus sync's 401, or the Gist sync's last error)
//   while the backup is on; changes since its last save stay on this computer only.
// - `refused`: the same while the backup is off: the token banner of today (T2.15). Until the
//   Gist state was read (or failed to be), a 401 waits, so one alert does not flash into the other.
// - `expiring`: the token expires within a week, counted in local days (0 is today). A refused
//   token needs renewing anyway, so either refusal takes the place of this one.
// - `off`: the backup is off with a last error, so a failure stopped it (or an attempt to turn it
//   on failed); turning it off by hand clears the error and shows nothing.
// - `waiting` (review F2): the landing is `restorable` (landing.ts): the backup of this account
//   waits on GitHub for a device without data. It takes the place of `off`, which waits for the
//   landing so one does not flash into the other, and hides while the token is refused.
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { wallTimeOf } from '@/shared/time/zoned-time';

export type BackupAlert =
  | { readonly kind: 'stopped'; readonly since: string | null }
  | { readonly kind: 'refused' }
  | { readonly kind: 'expiring'; readonly days: number }
  | { readonly kind: 'off' }
  | { readonly kind: 'waiting' };

export interface AlertFacts {
  /** The corpus sync stopped on GitHub's 401 (useSyncStatus). */
  readonly authFailed: boolean;
  /** The Gist sync's state, or null until it was read or when it could not be. */
  readonly gist: GistStatusView | null;
  /** The Gist state is being read for the first time. */
  readonly gistLoading: boolean;
  /** The profile's expiry: null for none, undefined when it was never asked. */
  readonly expiresAt: string | null | undefined;
  /** The landing is `restorable` (landing.ts); null until it is known. */
  readonly restorable: boolean | null;
  readonly now: number;
  readonly timeZone: string;
}

const DAY_MS = 86_400_000;
const WARN_DAYS = 7;

/** Local calendar days from `from` to `to`. */
function daysBetween(from: number, to: number, timeZone: string): number {
  const dayOf = (epoch: number): number => {
    const { year, month, day } = wallTimeOf(epoch, timeZone);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((dayOf(to) - dayOf(from)) / DAY_MS);
}

function expiring({ expiresAt, now, timeZone }: AlertFacts): readonly BackupAlert[] {
  if (typeof expiresAt !== 'string') {
    return [];
  }
  const at = Date.parse(expiresAt);
  if (!(at > now && at - now <= WARN_DAYS * DAY_MS)) {
    return [];
  }
  return [{ kind: 'expiring', days: daysBetween(now, at, timeZone) }];
}

function refusal({ authFailed, gist, gistLoading }: AlertFacts): readonly BackupAlert[] {
  const on = gist?.enabled === true;
  if (on && (authFailed || gist.lastError?.code === 'token')) {
    return [{ kind: 'stopped', since: gist.lastSyncedAt }];
  }
  return authFailed && !gistLoading ? [{ kind: 'refused' }] : [];
}

function offOrWaiting(facts: AlertFacts, tokenRefused: boolean): readonly BackupAlert[] {
  const { gist, restorable } = facts;
  if (restorable === true) {
    return tokenRefused ? [] : [{ kind: 'waiting' }];
  }
  const failed = gist !== null && !gist.enabled && gist.lastError !== null;
  return restorable === false && failed ? [{ kind: 'off' }] : [];
}

export function backupAlerts(facts: AlertFacts): readonly BackupAlert[] {
  const refused = refusal(facts);
  const tokenRefused = refused.length > 0 || facts.authFailed;
  return [
    ...refused,
    ...(tokenRefused ? [] : expiring(facts)),
    ...offOrWaiting(facts, tokenRefused),
  ];
}
