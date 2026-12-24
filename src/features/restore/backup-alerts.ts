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
// - `waitingMerge` (review round 2 M3): the landing is `mergeable`: the same backup waits for a
//   device that gained records since its state was wiped; the settings take it in. It too takes
//   the place of `off` and hides while the token is refused.
// Review F3: a refusal counts only when it happened with the token in use, at or after the save
// that set the profile's verifiedAt (every token save sets it): right after a renewal, neither
// `stopped` nor `refused` shows for a failure of the old token. Until the profile was read, no
// refusal counts; without a profile, every one does. `off` and `waiting` hide while one lasts.
// Review round 2 L6: a save time later than now (the clock ran ahead when the token was saved),
// or one that cannot be read, tells nothing either, so every refusal counts. The library's time
// moves in steps (use-now.ts), so a save within one step of it counts as made already.
import type { SyncStatusData } from '@/features/corpus/use-sync-status';
import type { Landing } from './landing';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { NOW_STEP_MS } from '@/shared/time/use-now';
import { wallTimeOf } from '@/shared/time/zoned-time';

export type BackupAlert =
  | { readonly kind: 'stopped'; readonly since: string | null }
  | { readonly kind: 'refused' }
  | { readonly kind: 'expiring'; readonly days: number }
  | { readonly kind: 'off' }
  | { readonly kind: 'waiting' }
  | { readonly kind: 'waitingMerge' };

export interface AlertFacts {
  /** When the corpus sync last stopped on GitHub's 401 (corpusRefusedAt), or null. */
  readonly authFailedAt: string | null;
  /** When the token in use was saved: null without a profile, undefined until it was read. */
  readonly verifiedAt: string | null | undefined;
  /** The Gist sync's state, or null until it was read or when it could not be. */
  readonly gist: GistStatusView | null;
  /** The Gist state is being read for the first time. */
  readonly gistLoading: boolean;
  /** The profile's expiry: null for none, undefined when it was never asked. */
  readonly expiresAt: string | null | undefined;
  /** Where this user lands (landing.ts); null until it is known. */
  readonly landing: Landing | null;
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

/** The time of the corpus sync's latest 401 among its sources, or null. */
export function corpusRefusedAt(status: SyncStatusData | null): string | null {
  const times = [status?.starred, status?.owned]
    .map((source) => (source?.lastError?.code === 'auth' ? source.lastError.at : null))
    .filter((at): at is string => at !== null)
    .toSorted();
  return times.at(-1) ?? null;
}

/** Whether a refusal at `at` happened with the token in use. */
function isCurrent(at: string | null, verifiedAt: string | null | undefined, now: number): boolean {
  if (at === null || verifiedAt === undefined) {
    return false;
  }
  const saved = verifiedAt === null ? Number.NaN : Date.parse(verifiedAt);
  return !(saved <= now + NOW_STEP_MS) || Date.parse(at) >= saved;
}

/** The corpus sync's and the Gist sync's refusals of the token in use. */
function refusedNow({ authFailedAt, verifiedAt, gist, now }: AlertFacts) {
  const error = gist?.lastError;
  return {
    corpus: isCurrent(authFailedAt, verifiedAt, now),
    gist: error?.code === 'token' && isCurrent(error.at, verifiedAt, now),
  };
}

function refusal(facts: AlertFacts): readonly BackupAlert[] {
  const { gist, gistLoading } = facts;
  const now = refusedNow(facts);
  const refused = now.corpus || now.gist;
  if (gist?.enabled === true && refused) {
    return [{ kind: 'stopped', since: gist.lastSyncedAt }];
  }
  return refused && !gistLoading ? [{ kind: 'refused' }] : [];
}

function offOrWaiting(facts: AlertFacts, tokenRefused: boolean): readonly BackupAlert[] {
  const { gist, landing } = facts;
  if (tokenRefused || landing === null) {
    return [];
  }
  if (landing === 'restorable') {
    return [{ kind: 'waiting' }];
  }
  if (landing === 'mergeable') {
    return [{ kind: 'waitingMerge' }];
  }
  const failed = gist !== null && !gist.enabled && gist.lastError !== null;
  return failed ? [{ kind: 'off' }] : [];
}

export function backupAlerts(facts: AlertFacts): readonly BackupAlert[] {
  const refused = refusal(facts);
  const tokenRefused = refused.length > 0 || refusedNow(facts).corpus;
  return [
    ...refused,
    ...(tokenRefused ? [] : expiring(facts)),
    ...offOrWaiting(facts, tokenRefused),
  ];
}
