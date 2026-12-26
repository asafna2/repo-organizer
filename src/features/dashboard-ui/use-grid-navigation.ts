// Keyboard movement between the cards or rows of a virtual list (T2.15): one item is in the tab
// order (a roving tabindex), and the arrows, PageUp, PageDown, Home and End move the focus. The
// item in the tab order always stays rendered, even far outside the window, so Tab always reaches
// the list (review H2). It follows its repository id, so a sync that inserts repos before it does
// not move it; a new query (`resetKey`) starts over at the first item. The caller scrolls the
// target into view; this hook focuses it once rendered.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useT } from '@/shared/i18n/use-t';
import { nextFocusIndex } from './grid-layout';

export interface GridNavigationOptions {
  /** The items in their order; only the ids are read. */
  readonly items: readonly { readonly id: number }[];
  readonly columns: number;
  /** The height of one virtual row, for PageUp and PageDown. */
  readonly rowSize: number;
  readonly listRef: RefObject<HTMLElement | null>;
  /** Changes with the query: the tab order then starts over at the first item. */
  readonly resetKey: string;
  /** D64 (S5): the first item takes two cells of the first row. */
  readonly wide?: boolean;
}

export interface GridNavigation {
  /** The item in the tab order, which is always rendered. */
  readonly focusIndex: number;
  /** Handles a key on the list; returns the item the focus moves to, or null. */
  readonly move: (event: KeyboardEvent<HTMLElement>) => number | null;
  /** Records the item that received the focus, by its repository id. */
  readonly focusItem: (id: number) => void;
}

/** The item of a list in the tab order, where the focus returns to (review M3). */
export const TAB_ORDER_ITEM = '[data-nav-index][tabindex="0"]';

function itemSelector(index: number): string {
  return `[data-nav-index="${String(index)}"]`;
}

interface FocusedId {
  readonly resetKey: string;
  /** The repository in the tab order; null means the first item. */
  readonly id: number | null;
}

/** The focused repository id, forgotten when `resetKey` changes. */
function useFocusedId(resetKey: string): readonly [number | null, (id: number | null) => void] {
  const [focused, setFocused] = useState<FocusedId>({ resetKey, id: null });
  if (focused.resetKey !== resetKey) {
    setFocused({ resetKey, id: null });
  }
  const setId = useCallback((id: number | null) => {
    setFocused((current) => ({ resetKey: current.resetKey, id }));
  }, []);
  return [focused.resetKey === resetKey ? focused.id : null, setId];
}

export function useGridNavigation(options: GridNavigationOptions): GridNavigation {
  const { items, columns, rowSize, listRef, resetKey, wide = false } = options;
  const { dir } = useT();
  const [focusedId, setFocusedId] = useFocusedId(resetKey);
  const pending = useRef<number | null>(null);
  const found = useMemo(
    () => (focusedId === null ? -1 : items.findIndex((item) => item.id === focusedId)),
    [items, focusedId],
  );
  const focusIndex = Math.max(0, found);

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
      const context = { count: items.length, columns, rtl: dir === 'rtl', pageRows, wide };
      const next = nextFocusIndex(event.key, focusIndex, context);
      if (next === null) {
        return null;
      }
      event.preventDefault();
      pending.current = next;
      setFocusedId(items[next]?.id ?? null);
      return next;
    },
    [items, columns, rowSize, dir, focusIndex, setFocusedId, wide],
  );

  return { focusIndex, move, focusItem: setFocusedId };
}
