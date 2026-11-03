// Delivers the newest of the values pushed at most once per `intervalMs`: the first one as soon as
// the last delivery is `intervalMs` old, later ones at the end of the interval (only the newest of
// them). The library's live user data uses it (use-live-user-data.ts).

export interface Throttle<T> {
  readonly push: (value: T) => void;
  readonly stop: () => void;
}

export function throttleLatest<T>(intervalMs: number, deliver: (value: T) => void): Throttle<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  let pending: { readonly value: T } | null = null;
  const flush = (): void => {
    timer = null;
    last = Date.now();
    if (pending !== null) {
      const { value } = pending;
      pending = null;
      deliver(value);
    }
  };
  return {
    push: (value: T): void => {
      pending = { value };
      timer ??= setTimeout(flush, Math.max(0, last + intervalMs - Date.now()));
    },
    stop: (): void => {
      if (timer !== null) {
        clearTimeout(timer);
      }
    },
  };
}
