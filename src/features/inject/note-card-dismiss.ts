// D60 (2026-11-13): what closes the open note card, besides the pointer leaving it
// (use-note-card.ts): a press outside the note and the card, Escape, a scroll of the page, a
// resize, and a move back or forward in the history. The panel lives in a closed shadow root, so a
// listener on the document sees a press inside it retargeted to the host and cannot tell the card
// from the head: the root's own listener judges those, the document's only the presses outside
// the host. Key events stop at the shadow root (mount.ts, code review H2), so Escape is heard
// there, and on the document while the focus is elsewhere in the page; code review L4: the
// document hears it as it comes down (capture), so a handler of the page that stops it on its way
// up keeps no card open. The window's scroll listener does not capture, so a scroll inside the
// card (it scrolls when it is taller than the room under the note) leaves it open.

type Listener = readonly [
  target: EventTarget | null,
  type: string,
  listener: (event: Event) => void,
  capture: boolean,
];

export interface CardDismiss {
  /** The note button the card belongs to. */
  readonly button: HTMLElement;
  /** The card, while it is drawn. */
  readonly card: () => HTMLElement | null;
  readonly close: () => void;
}

function pressedIn(event: Event, nodes: readonly (Node | null)[]): boolean {
  const path = event.composedPath();
  return nodes.some((node) => node !== null && path.includes(node));
}

function isEscape(event: Event): boolean {
  return event instanceof KeyboardEvent && event.key === 'Escape';
}

/** Listens for what closes the card (see the file comment); gives the call that stops it. */
export function listenForDismiss({ button, card, close }: CardDismiss): () => void {
  const root = button.getRootNode();
  const doc = button.ownerDocument;
  const host = root instanceof ShadowRoot ? root.host : null;
  // Outside a shadow root (tests) the root is the document, which needs one listener only.
  const page = host === null ? null : doc;
  const view = doc.defaultView;
  const closeUnless = (inside: () => readonly (Node | null)[]) => (event: Event) => {
    if (!pressedIn(event, inside())) {
      close();
    }
  };
  const onKey = (event: Event) => {
    if (isEscape(event)) {
      close();
    }
  };
  const listeners: readonly Listener[] = [
    [root, 'pointerdown', closeUnless(() => [button, card()]), true],
    [page, 'pointerdown', closeUnless(() => [host]), true],
    [root, 'keydown', onKey, false],
    [page, 'keydown', onKey, true],
    [view, 'resize', close, false],
    [view, 'scroll', close, false],
    [view, 'popstate', close, false],
  ];
  listeners.forEach(([target, type, listener, capture]) => {
    target?.addEventListener(type, listener, capture);
  });
  return () => {
    listeners.forEach(([target, type, listener, capture]) => {
      target?.removeEventListener(type, listener, capture);
    });
  };
}
