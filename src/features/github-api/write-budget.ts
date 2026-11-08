// The budget of GitHub writes (T7.23, PRD 3.8, R28): at most one write a second, 60 in any minute
// and 450 in any hour (the interim default of Gate G3, S3 not run), for all writes together: the
// stars of an owner-page import (FR-19), the bulk unstar of P6 and, from P9, Lists. The PRD calls
// the shared state a token bucket; it keeps the start time of every write of the last hour, so
// each limit is checked over a window that slides. A refilling bucket of 450 would let up to 900
// writes through in the first hour. A rate limit answer pauses every writer: a secondary limit
// for `retry-after`, but at least 1, 2 and then 4 minutes for the strikes in a row (PRD 3.5, the
// rule of review M4 in corpus/sync-run.ts), a primary limit until its reset. Pure functions over
// a plain state; write-throttle.ts keeps the state in storage.local under a lock.
import { z } from 'zod';
import { SECONDARY_BACKOFF_MS } from './rate-limit';

export interface WriteBudget {
  /** The least time between the starts of two writes. */
  readonly minIntervalMs: number;
  /** The most writes that start in any window of a minute. */
  readonly perMinute: number;
  /** The most writes that start in any window of an hour. */
  readonly perHour: number;
}

/** PRD 3.8 and Gate G3's interim default: below GitHub's content limit of about 80 and 500. */
export const WRITE_BUDGET: WriteBudget = { minIntervalMs: 1000, perMinute: 60, perHour: 450 };

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
/** The longest pause a stored state can ask for: GitHub's primary window (security L2, L5). */
export const MAX_PAUSE_MS = HOUR_MS;

export const throttleStateSchema = z.strictObject({
  v: z.literal(1),
  /** When each write of the last hour started, oldest first. */
  grants: z.array(z.number().int().nonnegative()).max(2000).readonly(),
  /** No write starts before this: the pause of the last rate limit answer. */
  pausedUntil: z.number().int().nonnegative().nullable(),
  /** Secondary limits in a row; a successful write clears them. */
  strikes: z.number().int().min(0).max(1000),
});
export type ThrottleState = z.output<typeof throttleStateSchema>;

export const EMPTY_THROTTLE_STATE: ThrottleState = {
  v: 1,
  grants: [],
  pausedUntil: null,
  strikes: 0,
};

/**
 * Security review L-6: the state as the clock allows it, no grant after `now` (the clock went back
 * after a burst) and no pause beyond `now + MAX_PAUSE_MS` (a pause kept while the clock ran fast).
 * Kept, so the grants age out an hour from now and the pause ends, instead of staying ahead for
 * as long as the clock was off. The same state when nothing was off.
 */
export function clampToClock(state: ThrottleState, now: number): ThrottleState {
  const ahead = state.grants.some((grant) => grant > now);
  const pauseCap = now + MAX_PAUSE_MS;
  const longPause = state.pausedUntil !== null && state.pausedUntil > pauseCap;
  if (!ahead && !longPause) {
    return state;
  }
  return {
    ...state,
    grants: state.grants.map((grant) => Math.min(grant, now)),
    pausedUntil: longPause ? pauseCap : state.pausedUntil,
  };
}

/** The grants that count at `now`, oldest first: a future one (the clock went back) as now. */
function liveGrants(grants: readonly number[], now: number): readonly number[] {
  return grants
    .map((grant) => Math.min(grant, now))
    .filter((grant) => now - grant < HOUR_MS)
    .toSorted((a, b) => a - b);
}

/** When a window of `windowMs` with room for `limit` writes lets one more start. */
function windowSlot(grants: readonly number[], now: number, limit: number, windowMs: number) {
  const inWindow = grants.filter((grant) => now - grant < windowMs);
  const leaving = inWindow.length >= limit ? inWindow[inWindow.length - limit] : undefined;
  return leaving === undefined ? now : leaving + windowMs;
}

/** The earliest time, not before `now`, at which one more write keeps every limit. */
export function nextSlot(
  state: ThrottleState,
  now: number,
  budget: WriteBudget = WRITE_BUDGET,
): number {
  const grants = liveGrants(state.grants, now);
  const last = grants.at(-1);
  const paused = state.pausedUntil === null ? now : Math.min(state.pausedUntil, now + MAX_PAUSE_MS);
  return Math.max(
    now,
    paused,
    last === undefined ? now : last + budget.minIntervalMs,
    windowSlot(grants, now, budget.perMinute, MINUTE_MS),
    windowSlot(grants, now, budget.perHour, HOUR_MS),
  );
}

/** The state after a write started at `at`; grants over an hour old leave it. */
export function withGrant(state: ThrottleState, at: number): ThrottleState {
  return { ...state, grants: [...liveGrants(state.grants, at), at] };
}

function laterPause(current: number | null, until: number): number {
  return current === null ? until : Math.max(current, until);
}

/** After a secondary limit: `retry-after`, but at least 1, 2 and then 4 minutes in a row. */
export function withSecondaryLimit(
  state: ThrottleState,
  now: number,
  retryAfterMs: number,
): ThrottleState {
  const strikes = state.strikes + 1;
  const floor = SECONDARY_BACKOFF_MS[Math.min(strikes, SECONDARY_BACKOFF_MS.length) - 1] ?? 0;
  const pause = Math.min(Math.max(retryAfterMs, floor), MAX_PAUSE_MS);
  return { ...state, strikes, pausedUntil: laterPause(state.pausedUntil, now + pause) };
}

/** After a primary limit: no write until the reset, an hour away at most. */
export function withPrimaryLimit(
  state: ThrottleState,
  now: number,
  resetAt: number,
): ThrottleState {
  const until = Math.min(Math.max(resetAt, now), now + MAX_PAUSE_MS);
  return { ...state, pausedUntil: laterPause(state.pausedUntil, until) };
}

/** After a successful write: the secondary limits in a row are over. */
export function withSuccess(state: ThrottleState): ThrottleState {
  return state.strikes === 0 ? state : { ...state, strikes: 0 };
}

/** When the last of the next `count` writes could start: the estimate the UI shows (PRD 3.8). */
export function estimateDoneAt(
  state: ThrottleState,
  now: number,
  count: number,
  budget: WriteBudget = WRITE_BUDGET,
): number {
  let current = state;
  let at = now;
  for (let index = 0; index < count; index += 1) {
    at = nextSlot(current, at, budget);
    current = withGrant(current, at);
  }
  return at;
}
