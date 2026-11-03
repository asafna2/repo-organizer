// SyncMeta stamps (PRD 3.3, 3.7): `updatedAt = max(now, lastKnownUpdatedAt + 1ms)`. A stamper
// remembers the last stamp it gave, so its stamps keep increasing when the clock goes backwards
// (a manual change, an NTP correction) or two writes land in the same millisecond. The stamp of
// the record being replaced counts as known too, so an edit always sorts after the version it
// replaces in last-write-wins, even across restarts and contexts. The `+1 ms` guards against
// small skew only (review M3): a known stamp more than MAX_STAMP_SKEW_MS ahead of the clock (a
// far-future `updatedAt` from a file, or a clock that was wrong for a while) is ignored with a
// warning, so it can never push every later stamp into the future. A stamp that is not a valid
// ISO date-time (past year 9999) is never remembered.
import type { IsoDateTime } from '@/shared/db/types';
import { isoDateTimeSchema } from '@/shared/db/user-schema';
import type { Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';

export const STAMP_STEP_MS = 1;
/** PRD 3.7 "large skew": a known stamp further ahead of the clock than this is ignored. */
export const MAX_STAMP_SKEW_MS = 24 * 60 * 60_000;

export interface Stamper {
  /** A stamp after the clock's now, after every stamp given before, and after `previous`. */
  readonly next: (previous?: IsoDateTime | null) => IsoDateTime;
  /** Learns a stamp given elsewhere on this device (the stored high-water mark, review M4). */
  readonly observe: (stamp: IsoDateTime | null) => void;
  /** The last stamp given or observed; null before the first. */
  readonly last: () => IsoDateTime | null;
}

function epochOf(stamp: IsoDateTime | null | undefined): number | null {
  if (stamp === null || stamp === undefined) {
    return null;
  }
  const epoch = Date.parse(stamp);
  return Number.isNaN(epoch) ? null : epoch;
}

/** How far the furthest known stamp beyond MAX_STAMP_SKEW_MS is ahead of `now`; 0 when none. */
export function skewOf(now: number, known: readonly (IsoDateTime | null | undefined)[]): number {
  return known.reduce<number>((ahead, stamp) => {
    const epoch = epochOf(stamp);
    return epoch !== null && epoch - now > MAX_STAMP_SKEW_MS ? Math.max(ahead, epoch - now) : ahead;
  }, 0);
}

function nextEpoch(now: number, known: readonly (IsoDateTime | null | undefined)[]): number {
  return known.reduce<number>((latest, stamp) => {
    const epoch = epochOf(stamp);
    return epoch === null || epoch - now > MAX_STAMP_SKEW_MS
      ? latest
      : Math.max(latest, epoch + STAMP_STEP_MS);
  }, now);
}

/**
 * `max(now, t + 1 ms)` over every known stamp `t`, as ISO 8601; unreadable values and values
 * more than MAX_STAMP_SKEW_MS ahead of `now` are ignored.
 */
export function nextStamp(
  now: number,
  known: readonly (IsoDateTime | null | undefined)[] = [],
): IsoDateTime {
  return new Date(nextEpoch(now, known)).toISOString();
}

/** Whether a stamp can be stored: an ISO date-time that the record schemas accept. */
export function isValidStamp(stamp: IsoDateTime | null | undefined): stamp is IsoDateTime {
  return isoDateTimeSchema.safeParse(stamp).success;
}

/**
 * A stamper on `clock`; `seed` is a stamp it must stay after (for example one read back). Large
 * skew is reported to `logger` (the gap only, never the stamp's record).
 */
export function createStamper(
  clock: Clock = systemClock,
  seed: IsoDateTime | null = null,
  logger?: Logger,
): Stamper {
  let last: IsoDateTime | null = isValidStamp(seed) ? seed : null;
  return {
    next: (previous) => {
      const now = clock.now();
      const ahead = skewOf(now, [last, previous]);
      if (ahead > 0) {
        logger?.warn('A stamp far ahead of the clock was ignored.', { aheadMs: ahead });
      }
      const stamp = nextStamp(now, [last, previous]);
      if (!isValidStamp(stamp)) {
        return new Date(now).toISOString();
      }
      last = stamp;
      return stamp;
    },
    observe: (stamp) => {
      if (isValidStamp(stamp) && (last === null || Date.parse(stamp) > Date.parse(last))) {
        last = stamp;
      }
    },
    last: () => last,
  };
}
