import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixedClock, manualClock, systemClock } from './clock';

const START = Date.UTC(2026, 10, 3, 12, 0, 0);

describe('systemClock', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports the current system time in epoch milliseconds', () => {
    vi.useFakeTimers();
    vi.setSystemTime(START);

    expect(systemClock.now()).toBe(START);

    vi.advanceTimersByTime(1500);
    expect(systemClock.now()).toBe(START + 1500);
  });
});

describe('fixedClock', () => {
  it('always reports the same instant', () => {
    const clock = fixedClock(START);

    expect(clock.now()).toBe(START);
    expect(clock.now()).toBe(START);
  });

  it('rejects an instant that is not a finite number', () => {
    expect(() => fixedClock(Number.NaN)).toThrow(RangeError);
    expect(() => fixedClock(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('manualClock', () => {
  it('starts at the given instant', () => {
    expect(manualClock(START).now()).toBe(START);
  });

  it('moves forward only when advanced', () => {
    const clock = manualClock(START);

    clock.advance(60_000);
    clock.advance(1);

    expect(clock.now()).toBe(START + 60_001);
  });

  it('jumps to an explicit instant, also backwards', () => {
    const clock = manualClock(START);

    clock.set(START - 1000);

    expect(clock.now()).toBe(START - 1000);
  });

  it('rejects a negative or non-finite step and keeps its time', () => {
    const clock = manualClock(START);

    expect(() => {
      clock.advance(-1);
    }).toThrow(RangeError);
    expect(() => {
      clock.advance(Number.NaN);
    }).toThrow(RangeError);
    expect(() => {
      clock.set(Number.NaN);
    }).toThrow(RangeError);
    expect(clock.now()).toBe(START);
  });

  it('rejects a start instant that is not a finite number', () => {
    expect(() => manualClock(Number.NaN)).toThrow(RangeError);
  });
});
