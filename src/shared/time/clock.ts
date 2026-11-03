// An injectable source of "now", so time-dependent code (sync schedule, follow-ups, snooze,
// undo expiry) can be tested without real waiting. Times are epoch milliseconds (UTC).

export interface Clock {
  readonly now: () => number;
}

export interface ManualClock extends Clock {
  /** Moves the clock forward by `ms` (zero or more). */
  readonly advance: (ms: number) => void;
  /** Jumps to an explicit instant, forwards or backwards. */
  readonly set: (epochMs: number) => void;
}

function assertFinite(value: number, what: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${what} must be a finite number of milliseconds.`);
  }
}

export const systemClock: Clock = {
  now: () => Date.now(),
};

export function fixedClock(epochMs: number): Clock {
  assertFinite(epochMs, 'The fixed instant');
  return { now: () => epochMs };
}

export function manualClock(startMs: number): ManualClock {
  assertFinite(startMs, 'The start instant');
  let current = startMs;

  return {
    now: () => current,
    advance: (ms) => {
      assertFinite(ms, 'The step');
      if (ms < 0) {
        throw new RangeError('The step must not be negative; use set() to go back in time.');
      }
      current += ms;
    },
    set: (epochMs) => {
      assertFinite(epochMs, 'The instant');
      current = epochMs;
    },
  };
}
