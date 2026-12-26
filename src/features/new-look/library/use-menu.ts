// D64: the keys and the pointer of the new look's menus (the brand row's menu, a card's "More
// actions", the due card's snooze). A menu button opens one (aria-haspopup, aria-expanded) and the
// focus goes to its checked item, else its first one; the arrow keys, Home and End move between
// the items, Escape closes it and gives the focus back to the button, and so does a pick that
// stays on the page; Tab or a press outside closes it. Left and Right move along a row of choices
// side by side (a group, as the theme and the language are), as the page reads (review S).
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';

export const MENU_ITEMS = '[role="menuitem"], [role="menuitemradio"]';

/** The item Up, Down, Home or End goes to, or null for another key. */
function columnStep(index: number, last: number, key: string): number | null {
  const steps: Readonly<Record<string, number>> = {
    ArrowDown: index >= last ? 0 : index + 1,
    ArrowUp: index <= 0 ? last : index - 1,
    Home: 0,
    End: last,
  };
  return Object.hasOwn(steps, key) ? (steps[key] ?? null) : null;
}

/** The item Left or Right goes to in the focused item's row, wrapping at its ends, or null. */
function rowStep(items: readonly HTMLElement[], index: number, key: string): number | null {
  const current = items[index];
  const row = current?.closest('[role="group"]');
  if (current === undefined || row === null || row === undefined) {
    return null;
  }
  const inRow = items.filter((item) => row.contains(item));
  const rtl = current.closest('[dir]')?.getAttribute('dir') === 'rtl';
  const forward = (key === 'ArrowRight') !== rtl;
  const next = inRow[(inRow.indexOf(current) + (forward ? 1 : inRow.length - 1)) % inRow.length];
  return next === undefined ? null : items.indexOf(next);
}

/** Moves the focus between the menu's items with the arrow keys, Home and End. */
function moveFocus(menu: HTMLElement, key: string): boolean {
  const items = Array.from(menu.querySelectorAll<HTMLElement>(MENU_ITEMS));
  const index = items.findIndex((item) => item === document.activeElement);
  const sideways = key === 'ArrowLeft' || key === 'ArrowRight';
  const target = sideways ? rowStep(items, index, key) : columnStep(index, items.length - 1, key);
  if (target === null) {
    return false;
  }
  items[target]?.focus();
  return true;
}

function useOutsideClose(
  open: boolean,
  inside: () => readonly (Element | null)[],
  close: () => void,
) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node) || !inside().some((part) => part?.contains(target) === true)) {
        close();
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, inside, close]);
}

/** The menu's state: open or closed, its focus on opening, and its keys. */
export function useMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const inside = useCallback(() => [button.current, menu.current] as const, []);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  /** Closes the menu after a pick that stays on the page: the focus goes back to its button. */
  const done = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);
  useOutsideClose(open, inside, close);
  useEffect(() => {
    if (open) {
      const items = menu.current?.querySelectorAll<HTMLElement>(MENU_ITEMS);
      const checked = menu.current?.querySelector<HTMLElement>('[aria-checked="true"]');
      (checked ?? items?.[0])?.focus();
    }
  }, [open]);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      done();
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (menu.current !== null && moveFocus(menu.current, event.key)) {
      event.preventDefault();
    }
  };
  return { open, setOpen, close, done, button, menu, onKeyDown };
}
