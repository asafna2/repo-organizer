// D64: the keys and the pointer of the new look's menus (the brand row's menu, a card's "More
// actions", the due card's snooze). A menu button opens one (aria-haspopup, aria-expanded) and the
// focus goes to its checked item, else its first one; the arrow keys, Home and End move between
// the items, Escape closes it and gives the focus back to the button, and so does a pick that
// stays on the page; Tab or a press outside closes it.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';

export const MENU_ITEMS = '[role="menuitem"], [role="menuitemradio"]';

/** Moves the focus between the menu's items with the arrow keys, Home and End. */
function moveFocus(menu: HTMLElement, key: string): boolean {
  const items = Array.from(menu.querySelectorAll<HTMLElement>(MENU_ITEMS));
  const index = items.findIndex((item) => item === document.activeElement);
  const last = items.length - 1;
  const steps: Readonly<Record<string, number>> = {
    ArrowDown: index >= last ? 0 : index + 1,
    ArrowUp: index <= 0 ? last : index - 1,
    Home: 0,
    End: last,
  };
  if (!Object.hasOwn(steps, key)) {
    return false;
  }
  items[steps[key] ?? 0]?.focus();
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
