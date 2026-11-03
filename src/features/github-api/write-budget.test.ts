import { describe, expect, it } from 'vitest';
import {
  EMPTY_THROTTLE_STATE,
  HOUR_MS,
  MAX_PAUSE_MS,
  MINUTE_MS,
  WRITE_BUDGET,
  estimateDoneAt,
  nextSlot,
  withGrant,
  withPrimaryLimit,
  withSecondaryLimit,
  withSuccess,
  type ThrottleState,
  type WriteBudget,
} from './write-budget';

// T7.23, PRD 3.8, R28: one budget for every GitHub write (stars of an owner-page import, the
// unstar of P6, Lists in P9): at most one write a second, 60 in any minute and 450 in any hour
// (Gate G3 interim default). A rate limit answer pauses every writer: a secondary limit for
// retry-after, but at least 1, 2 and then 4 minutes (PRD 3.5), a primary limit until its reset.

const NOW = Date.parse('2026-11-03T10:00:00Z');

function stateWith(grants: readonly number[], extra: Partial<ThrottleState> = {}): ThrottleState {
  return { ...EMPTY_THROTTLE_STATE, grants, ...extra };
}

/** Starts `count` writes from NOW, each as early as the budget lets it; their start times. */
function simulate(count: number, budget: WriteBudget = WRITE_BUDGET): readonly number[] {
  let state = EMPTY_THROTTLE_STATE;
  let at = NOW;
  let starts: readonly number[] = [];
  for (let index = 0; index < count; index += 1) {
    at = nextSlot(state, at, budget);
    state = withGrant(state, at);
    starts = [...starts, at];
  }
  return starts;
}

/** The most writes that start within one window of `windowMs`, wherever it begins. */
function busiestWindow(starts: readonly number[], windowMs: number): number {
  return Math.max(
    ...starts.map(
      (start) => starts.filter((other) => other >= start && other < start + windowMs).length,
    ),
  );
}

describe('the write budget', () => {
  it('is one write a second, 60 a minute and 450 an hour (Gate G3 interim default)', () => {
    expect(WRITE_BUDGET).toEqual({ minIntervalMs: 1000, perMinute: 60, perHour: 450 });
  });

  it('lets the first write start at once and the next one a second after the last', () => {
    expect(nextSlot(EMPTY_THROTTLE_STATE, NOW)).toBe(NOW);
    expect(nextSlot(stateWith([NOW - 400]), NOW)).toBe(NOW + 600);
    expect(nextSlot(stateWith([NOW - 5000]), NOW)).toBe(NOW);
  });

  it('keeps every sliding minute within 60 and every hour within 450, over 1,000 writes', () => {
    const starts = simulate(1000);
    const gaps = starts.slice(1).map((start, index) => start - (starts[index] ?? 0));

    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1000);
    expect(busiestWindow(starts, MINUTE_MS)).toBeLessThanOrEqual(60);
    expect(busiestWindow(starts, HOUR_MS)).toBe(450);
    // PRD 3.8: a first push of 1,000 writes takes about two hours, not one.
    expect((starts.at(-1) ?? 0) - NOW).toBeGreaterThanOrEqual(2 * HOUR_MS);
  });

  it('lets a minute budget bind when writes may come closer than a second', () => {
    const budget = { minIntervalMs: 0, perMinute: 3, perHour: 10 };

    expect(nextSlot(stateWith([NOW - 20_000, NOW - 10_000, NOW]), NOW, budget)).toBe(
      NOW + MINUTE_MS - 20_000,
    );
    expect(busiestWindow(simulate(25, budget), MINUTE_MS)).toBe(3);
    expect(busiestWindow(simulate(25, budget), HOUR_MS)).toBe(10);
  });

  it('counts a write the clock puts in the future as now, and forgets those over an hour old', () => {
    expect(nextSlot(stateWith([NOW + 30 * MINUTE_MS]), NOW)).toBe(NOW + 1000);
    expect(withGrant(stateWith([NOW - HOUR_MS - 1, NOW - 10_000]), NOW).grants).toEqual([
      NOW - 10_000,
      NOW,
    ]);
  });

  it('waits retry-after after a secondary limit, but at least 1, 2 and then 4 minutes', () => {
    const first = withSecondaryLimit(EMPTY_THROTTLE_STATE, NOW, 30_000);
    const second = withSecondaryLimit(first, NOW, 30_000);
    const third = withSecondaryLimit(second, NOW, 0);
    const fourth = withSecondaryLimit(third, NOW, 0);

    expect(first).toMatchObject({ strikes: 1, pausedUntil: NOW + 60_000 });
    expect(second).toMatchObject({ strikes: 2, pausedUntil: NOW + 120_000 });
    expect(third).toMatchObject({ strikes: 3, pausedUntil: NOW + 240_000 });
    expect(fourth).toMatchObject({ strikes: 4, pausedUntil: NOW + 240_000 });
    expect(withSecondaryLimit(EMPTY_THROTTLE_STATE, NOW, 300_000).pausedUntil).toBe(NOW + 300_000);
    expect(nextSlot(first, NOW)).toBe(NOW + 60_000);
    expect(withSuccess(fourth)).toMatchObject({ strikes: 0 });
  });

  it('pauses until the reset after a primary limit, never longer than an hour', () => {
    expect(withPrimaryLimit(EMPTY_THROTTLE_STATE, NOW, NOW + 600_000).pausedUntil).toBe(
      NOW + 600_000,
    );
    expect(withPrimaryLimit(EMPTY_THROTTLE_STATE, NOW, NOW + 5 * HOUR_MS).pausedUntil).toBe(
      NOW + MAX_PAUSE_MS,
    );
    expect(nextSlot(stateWith([], { pausedUntil: NOW + 9 * HOUR_MS }), NOW)).toBe(
      NOW + MAX_PAUSE_MS,
    );
  });

  it('keeps the later of two pauses', () => {
    const long = withPrimaryLimit(EMPTY_THROTTLE_STATE, NOW, NOW + 600_000);

    expect(withSecondaryLimit(long, NOW, 0).pausedUntil).toBe(NOW + 600_000);
  });

  it('estimates when the last of the next writes can start', () => {
    expect(estimateDoneAt(EMPTY_THROTTLE_STATE, NOW, 0)).toBe(NOW);
    expect(estimateDoneAt(EMPTY_THROTTLE_STATE, NOW, 3)).toBe(NOW + 2000);
    expect(estimateDoneAt(EMPTY_THROTTLE_STATE, NOW, 451)).toBe(NOW + HOUR_MS);
  });
});
