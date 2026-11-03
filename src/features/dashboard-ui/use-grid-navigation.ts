// Keyboard movement between the cards or rows of a virtual list (T2.15): one item is in the tab
// order (a roving tabindex), the arrows, PageUp, PageDown, Home and End move the focus, and the
// item that holds the focus stays rendered while the focus is in the list, even when it scrolls
// out of the window. The caller scrolls the target into view; this hook focuses it once rendered.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useT } from '@/shared/i18n/use-t';
import { nextFocusIndex } from './grid-layout';

export interface GridNavigationOptions {
  readonly count: number;
  readonly columns: number;
  /** The height of one virtual row, for PageUp and PageDown. */
  readonly rowSize: number;
  readonly listRef: RefObject<HTMLElement | null>;
}

export interface GridNavigation {
  /** The item in the tab order. */
  readonly focusIndex: number;
  /** The item to keep rendered: the focused one while the focus is in the list. */
  readonly keepIndex: number | null;
  /** Handles a key on the list; returns the item the focus moves to, or null. */
  readonly move: (event: KeyboardEvent<HTMLElement>) => number | null;
  readonly focusItem: (index: number) => void;
  readonly onFocus: () => void;
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void;
}

function itemSelector(index: number): string {
  return `[data-nav-index="${String(index)}"]`;
}

export function useGridNavigation(options: GridNavigationOptions): GridNavigation {
  const { count, columns, rowSize, listRef } = options;
  const { dir } = useT();
  const [rawIndex, setRawIndex] = useState(0);
  const [inside, setInside] = useState(false);
  const pending = useRef<number | null>(null);
  const focusIndex = Math.min(rawIndex, Math.max(0, count - 1));

  // After a move, focus the target as soon as it is rendered (it may need a scroll first).
  useEffect(() => {
    const target = pending.current;
    const element = target === null ? null : listRef.current?.querySelector(itemSelector(target));
    if (element instanceof HTMLElement) {
      pending.current = null;
      element.focus({ preventScroll: true });
    }
  });

  const move = useCallback(
    (event: KeyboardEvent<HTMLElement>): number | null => {
      if (!(event.target instanceof HTMLElement) || !event.target.matches('[data-nav-index]')) {
        return null;
      }
      const pageRows = Math.max(1, Math.floor(window.innerHeight / rowSize));
      const context = { count, columns, rtl: dir === 'rtl', pageRows };
      const next = nextFocusIndex(event.key, focusIndex, context);
      if (next === null) {
        return null;
      }
      event.preventDefault();
      pending.current = next;
      setRawIndex(next);
      return next;
    },
    [count, columns, rowSize, dir, focusIndex],
  );

  const onBlur = useCallback((event: FocusEvent<HTMLElement>) => {
    const into = event.relatedTarget;
    if (!(into instanceof Node) || !event.currentTarget.contains(into)) {
      setInside(false);
    }
  }, []);

  return {
    focusIndex,
    keepIndex: inside ? focusIndex : null,
    move,
    focusItem: setRawIndex,
    onFocus: () => {
      setInside(true);
    },
    onBlur,
  };
}
