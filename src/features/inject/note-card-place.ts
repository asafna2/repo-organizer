// D60 (2026-11-13): where the note card of a repository page's panel opens. Under the note button,
// from its inline-start edge (the right edge in Hebrew), 420px wide at most and kept inside its
// box with an edge of 8px. Code review M2: over the note when the room under it is short and the
// room over it larger; either way it ends inside the window, and scrolls inside itself when it is
// taller. With the Popover API the card is in the top layer, fixed to the viewport (a top-layer
// element is placed against the viewport, whatever its ancestors contain). Without it the card is
// absolute inside the panel: the frame's size container is also a layout container, so a fixed
// card would be placed against the frame, not the viewport. The place is measured once, as the
// card opens; a scroll or a resize closes it (note-card-dismiss.ts), so it never goes stale.

/** `top`: a popover in the top layer, fixed to the viewport; `panel`: absolute in the panel. */
export type CardLayer = 'top' | 'panel';

/** The note button's box on screen. */
export interface CardRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The box the card is placed in, on screen: the viewport, or the panel's padding box. */
export interface CardBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Where the card goes in its box: `offset` from the box's `edge` (its top for a card under the
 * note, its bottom for one over it), inline start, width and greatest height.
 */
export interface CardPlace {
  readonly layer: CardLayer;
  readonly edge: 'top' | 'bottom';
  readonly offset: number;
  readonly start: number;
  readonly width: number;
  readonly maxHeight: number;
}

export const CARD_WIDTH = 420;
/** The least room between the card and the side of its box. */
export const CARD_EDGE = 8;
/** The room between the note button and the card. */
export const CARD_GAP = 4;
/** Under this room the card looks for more over the note. */
export const CARD_MIN_HEIGHT = 120;

/**
 * Where the card of the note button `button` goes in `box` (see the file comment), in a window
 * `viewHeight` high. Code review M2: under the note, unless the room there is short and the room
 * over it larger; either way it ends inside the window and scrolls inside itself.
 */
export function cardPlace(
  button: CardRect,
  box: CardBox,
  layer: CardLayer,
  rtl: boolean,
  viewHeight: number,
): CardPlace {
  const width = Math.max(Math.min(CARD_WIDTH, box.width - 2 * CARD_EDGE), 0);
  const fromStart = rtl ? box.left + box.width - button.right : button.left - box.left;
  const start = Math.max(Math.min(fromStart, box.width - width - CARD_EDGE), CARD_EDGE);
  const under = viewHeight - button.bottom - CARD_GAP - CARD_EDGE;
  const over = button.top - CARD_GAP - CARD_EDGE;
  if (under < CARD_MIN_HEIGHT && over > under) {
    const offset = box.top + box.height - button.top + CARD_GAP;
    return { layer, edge: 'bottom', offset, start, width, maxHeight: over };
  }
  const offset = button.bottom - box.top + CARD_GAP;
  return { layer, edge: 'top', offset, start, width, maxHeight: Math.max(under, 0) };
}

/** The size of the viewport, as fixed boxes see it (without scroll bars), or of the window. */
function viewportSize(doc: Document): { readonly width: number; readonly height: number } {
  const { clientWidth, clientHeight } = doc.documentElement;
  const view = doc.defaultView;
  return {
    width: clientWidth > 0 ? clientWidth : (view?.innerWidth ?? 0),
    height: clientHeight > 0 ? clientHeight : (view?.innerHeight ?? 0),
  };
}

function viewportBox(doc: Document): CardBox {
  return { left: 0, top: 0, ...viewportSize(doc) };
}

/** The padding box of the panel around `button`, where an absolute card is placed. */
function panelBox(button: HTMLElement): CardBox {
  const panel = button.closest<HTMLElement>('.ro-panel') ?? button;
  const box = panel.getBoundingClientRect();
  return {
    left: box.left + panel.clientLeft,
    top: box.top + panel.clientTop,
    width: panel.clientWidth,
    height: panel.clientHeight,
  };
}

/**
 * Where the card of `button` opens now: in the top layer when the browser has popovers, unless
 * `layer` says (code review L3: a popover the browser refused goes to the panel).
 */
export function measureCard(
  button: HTMLElement,
  layer: CardLayer = 'showPopover' in button ? 'top' : 'panel',
): CardPlace {
  const rtl = button.closest('[dir]')?.getAttribute('dir') === 'rtl';
  const box = layer === 'top' ? viewportBox(button.ownerDocument) : panelBox(button);
  const { height } = viewportSize(button.ownerDocument);
  return cardPlace(button.getBoundingClientRect(), box, layer, rtl, height);
}
