// Code review M4: when a control swaps itself for something else (a form, the "Show" button of a
// hidden page, the empty list after Clear), the focused element leaves the page and the focus
// falls back to the body, where keyboard and screen reader users lose their place. These hooks move
// it to the element that takes over, and only while the focus is lost (D65: `takeFocusInScope`
// also while it is still in the same piece): a person who went on elsewhere meanwhile (an answer
// that came late) keeps their focus, and nothing takes the focus from the page on its own.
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

function isDocumentOrShadowRoot(node: Node): node is Node & DocumentOrShadowRoot {
  return 'activeElement' in node;
}

/**
 * D65: focuses `element` when the focus is lost, or still on another element of the piece around
 * it (its nearest ancestor that matches `scope`), as a step of the person's own flow there; never
 * when the person went elsewhere on the page meanwhile. Inside a shadow root the document's active
 * element is the host, so the root's own active element tells where the focus is.
 */
export function takeFocusInScope(element: HTMLElement | null, scope: string): void {
  if (element === null) {
    return;
  }
  const doc = element.ownerDocument;
  const lost = doc.activeElement === null || doc.activeElement === doc.body;
  const root = element.getRootNode();
  const active = isDocumentOrShadowRoot(root) ? root.activeElement : null;
  const inPiece = active !== null && element.closest(scope)?.contains(active) === true;
  if (lost || inPiece) {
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

/** D65: an element that takes the focus as it mounts, when it is lost or still in `scope`. */
export function useFocusInScopeOnMount<T extends HTMLElement>(scope: string): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    takeFocusInScope(ref.current, scope);
  }, [scope]);
  return ref;
}
