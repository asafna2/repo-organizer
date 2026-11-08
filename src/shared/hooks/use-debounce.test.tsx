import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebounce } from './use-debounce';

interface Props {
  readonly value: string;
  readonly delay: number;
}

function renderDebounce(initialProps: Props) {
  return renderHook(({ value, delay }: Props) => useDebounce(value, delay), { initialProps });
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the initial value immediately', () => {
    const { result } = renderDebounce({ value: 'first', delay: 300 });

    expect(result.current).toBe('first');
  });

  it('publishes a new value only after the delay', () => {
    const { result, rerender } = renderDebounce({ value: 'first', delay: 300 });

    rerender({ value: 'second', delay: 300 });
    advance(299);
    expect(result.current).toBe('first');

    advance(1);
    expect(result.current).toBe('second');
  });

  it('restarts the wait when the value changes again', () => {
    const { result, rerender } = renderDebounce({ value: 'a', delay: 300 });

    rerender({ value: 'ab', delay: 300 });
    advance(200);
    rerender({ value: 'abc', delay: 300 });
    advance(200);
    expect(result.current).toBe('a');

    advance(100);
    expect(result.current).toBe('abc');
  });

  it('waits for the new delay when the delay changes', () => {
    const { result, rerender } = renderDebounce({ value: 'a', delay: 300 });

    rerender({ value: 'b', delay: 1000 });
    advance(300);
    expect(result.current).toBe('a');

    advance(700);
    expect(result.current).toBe('b');
  });

  it('treats a negative or non-finite delay as zero', () => {
    const { result, rerender } = renderDebounce({ value: 'a', delay: -50 });

    rerender({ value: 'b', delay: -50 });
    advance(0);
    expect(result.current).toBe('b');

    rerender({ value: 'c', delay: Number.NaN });
    advance(0);
    expect(result.current).toBe('c');
  });

  it('debounces a function value instead of calling it', () => {
    const first = vi.fn(() => 'first result');
    const second = vi.fn(() => 'second result');
    const { result, rerender } = renderHook(
      ({ value }: { readonly value: () => string }) => useDebounce(value, 300),
      { initialProps: { value: first } },
    );
    expect(result.current).toBe(first);

    rerender({ value: second });
    advance(300);

    expect(result.current).toBe(second);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('cancels the pending update on unmount', () => {
    const { rerender, unmount } = renderDebounce({ value: 'a', delay: 300 });

    rerender({ value: 'b', delay: 300 });
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
