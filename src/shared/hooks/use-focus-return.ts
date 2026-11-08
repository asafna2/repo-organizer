// Code review M4: when a control swaps itself for something else (a form, the "Show" button of a
// hidden page, the empty list after Clear), the focused element leaves the page and the focus
// falls back to the body, where keyboard and screen reader users lose their place. These hooks move
// it to the element that takes over, and only while the focus is lost: a person who went on
// elsewhere meanwhile (an answer that came late) keeps their focus, and nothing takes the focus
// from the page on its own.
import { useEffect, useRef, type RefObject } from 'react';

/** Focuses `element` when the focus is lost (on the body, or nowhere). */
export function takeLostFocus(element: HTMLElement | null): void {
  if (element === null) {
    return;
  }
  const doc = element.ownerDocument;
  const active = doc.activeElement;
  if (active === null || active === doc.body) {
    element.focus();
  }
}

/** The ref of the element, and a call after which it takes the lost focus on the next render. */
export type FocusReturn<T extends HTMLElement> = readonly [RefObject<T | null>, () => void];

/** The element that gets the focus back once the control that replaced it goes away. */
export function useFocusReturn<T extends HTMLElement>(): FocusReturn<T> {
  const ref = useRef<T | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    if (pending.current && ref.current !== null) {
      pending.current = false;
      takeLostFocus(ref.current);
    }
  });
  const focusLater = () => {
    pending.current = true;
  };
  return [ref, focusLater];
}

/** An element that takes the lost focus when it mounts with `when` (one person's click away). */
export function useFocusOnMount<T extends HTMLElement>(when: boolean): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (when) {
      takeLostFocus(ref.current);
    }
  }, [when]);
  return ref;
}
