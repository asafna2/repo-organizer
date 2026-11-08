// The current time for relative dates on screen ("4 minutes ago"), stepped to `stepMs` so every
// component of a page agrees on it and re-renders only when it moves on.
import { useCallback, useSyncExternalStore } from 'react';

export const NOW_STEP_MS = 30_000;

export function useNow(stepMs: number = NOW_STEP_MS): number {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const timer = setInterval(onChange, stepMs);
      return () => {
        clearInterval(timer);
      };
    },
    [stepMs],
  );
  const read = useCallback(() => Math.floor(Date.now() / stepMs) * stepMs, [stepMs]);
  return useSyncExternalStore(subscribe, read, read);
}
