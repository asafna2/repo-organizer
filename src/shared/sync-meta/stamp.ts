// SyncMeta stamps (PRD 3.3, 3.7): `updatedAt = max(now, lastKnownUpdatedAt + 1ms)`. A stamper
// remembers the last stamp it gave, so its stamps keep increasing when the clock goes backwards
// (a manual change, an NTP correction) or two writes land in the same millisecond. The stamp of
// the record being replaced counts as known too, so an edit always sorts after the version it
// replaces in last-write-wins, even across restarts and contexts.
import type { IsoDateTime } from '@/shared/db/types';
import { systemClock, type Clock } from '@/shared/time/clock';

export const STAMP_STEP_MS = 1;

export interface Stamper {
  /** A stamp after the clock's now, after every stamp given before, and after `previous`. */
  readonly next: (previous?: IsoDateTime | null) => IsoDateTime;
}

function epochOf(stamp: IsoDateTime | null | undefined): number | null {
  if (stamp === null || stamp === undefined) {
    return null;
  }
  const epoch = Date.parse(stamp);
  return Number.isNaN(epoch) ? null : epoch;
}

function nextEpoch(now: number, known: readonly (IsoDateTime | null | undefined)[]): number {
  return known.reduce<number>((latest, stamp) => {
    const epoch = epochOf(stamp);
    return epoch === null ? latest : Math.max(latest, epoch + STAMP_STEP_MS);
  }, now);
}

/** `max(now, t + 1 ms)` over every known stamp `t`, as ISO 8601; unreadable values are ignored. */
export function nextStamp(
  now: number,
  known: readonly (IsoDateTime | null | undefined)[] = [],
): IsoDateTime {
  return new Date(nextEpoch(now, known)).toISOString();
}

/** A stamper on `clock`; `seed` is a stamp it must stay after (for example one read back). */
export function createStamper(
  clock: Clock = systemClock,
  seed: IsoDateTime | null = null,
): Stamper {
  let last: IsoDateTime | null = seed;
  return {
    next: (previous) => {
      const stamp = nextStamp(clock.now(), [last, previous]);
      last = stamp;
      return stamp;
    },
  };
}
