import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { throttleLatest } from './throttle-latest';

// Review M7: the throttle of the library's live user data, with fake timers: a burst of values
// within one interval is delivered as the first value and then only the newest one, so a test
// that ignored the interval would see every value.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('throttleLatest', () => {
  it('delivers a burst at most once per interval, the newest value last', () => {
    const deliver = vi.fn<(value: number) => void>();
    const gate = throttleLatest(1000, deliver);

    gate.push(1);
    vi.advanceTimersByTime(0);
    expect(deliver.mock.calls).toEqual([[1]]);

    gate.push(2);
    gate.push(3);
    vi.advanceTimersByTime(500);
    gate.push(4);
    vi.advanceTimersByTime(499);
    expect(deliver).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(deliver.mock.calls).toEqual([[1], [4]]);
  });

  it('delivers at once again once the last delivery is an interval old', () => {
    const deliver = vi.fn<(value: string) => void>();
    const gate = throttleLatest(1000, deliver);
    gate.push('first');
    vi.advanceTimersByTime(0);

    vi.advanceTimersByTime(1500);
    gate.push('later');
    vi.advanceTimersByTime(0);

    expect(deliver.mock.calls).toEqual([['first'], ['later']]);
  });

  it('delivers nothing after it is stopped', () => {
    const deliver = vi.fn<(value: number) => void>();
    const gate = throttleLatest(1000, deliver);
    gate.push(1);
    gate.stop();

    vi.advanceTimersByTime(2000);

    expect(deliver).not.toHaveBeenCalled();
  });
});
