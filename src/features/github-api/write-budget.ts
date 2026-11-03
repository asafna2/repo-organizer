// The budget of GitHub writes (T7.23, PRD 3.8). Stub: specified by write-budget.test.ts.
import { z } from 'zod';

export interface WriteBudget {
  readonly minIntervalMs: number;
  readonly perMinute: number;
  readonly perHour: number;
}

export const WRITE_BUDGET: WriteBudget = { minIntervalMs: 0, perMinute: 0, perHour: 0 };
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const MAX_PAUSE_MS = HOUR_MS;

export const throttleStateSchema = z.strictObject({
  v: z.literal(1),
  grants: z.array(z.number().int().nonnegative()).max(2000).readonly(),
  pausedUntil: z.number().int().nonnegative().nullable(),
  strikes: z.number().int().min(0).max(1000),
});
export type ThrottleState = z.output<typeof throttleStateSchema>;

export const EMPTY_THROTTLE_STATE: ThrottleState = {
  v: 1,
  grants: [],
  pausedUntil: null,
  strikes: 0,
};

export const nextSlot: (state: ThrottleState, now: number, budget?: WriteBudget) => number = (
  _state,
  now,
) => now;

export const withGrant: (state: ThrottleState, at: number) => ThrottleState = (state) => state;

export const withSecondaryLimit: (
  state: ThrottleState,
  now: number,
  retryAfterMs: number,
) => ThrottleState = (state) => state;

export const withPrimaryLimit: (
  state: ThrottleState,
  now: number,
  resetAt: number,
) => ThrottleState = (state) => state;

export const withSuccess: (state: ThrottleState) => ThrottleState = (state) => state;

export const estimateDoneAt: (
  state: ThrottleState,
  now: number,
  count: number,
  budget?: WriteBudget,
) => number = (_state, now) => now;
