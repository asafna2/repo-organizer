import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGrace } from './use-grace';

// Try-out 2026-11-12: a repository saved from the popup may reach an open dashboard tab a moment
// after its route does. The route waits a while for it (on for `ms` after each new key) before it
// calls the repository missing.

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function renderGrace(key: string | null) {
  return renderHook(({ current }: { current: string | null }) => useGrace(current, 1000), {
    initialProps: { current: key },
  });
}

describe('useGrace', () => {
  it('is on for a while after a key comes, then off', () => {
    const { result } = renderGrace('a');
    expect(result.current).toBe(true);

    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(result.current).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(false);
  });

  it('starts again for a new key, and is off without one', () => {
    const { result, rerender } = renderGrace('a');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(false);

    rerender({ current: 'b' });
    expect(result.current).toBe(true);

    rerender({ current: null });
    expect(result.current).toBe(false);
  });

  // Code review L11: a page that goes away leaves no timer behind.
  it('stops its timer when it goes away', () => {
    const { unmount } = renderGrace('a');
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
