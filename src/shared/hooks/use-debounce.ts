import { useEffect, useState } from 'react';

function normalizeDelay(delayMs: number): number {
  return Number.isFinite(delayMs) && delayMs > 0 ? delayMs : 0;
}

/**
 * Returns `value` once it has stopped changing for `delayMs` milliseconds, for example to
 * search only after the user pauses typing. A negative or non-finite delay counts as zero.
 */
export function useDebounce<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  const delay = normalizeDelay(delayMs);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debounced;
}
