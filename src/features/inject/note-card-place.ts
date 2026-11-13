// D60 (2026-11-13): where the note card of a repository page's panel opens (a typed stub until
// the feature).

/** `top`: a popover in the top layer, fixed to the viewport; `panel`: absolute in the panel. */
export type CardLayer = 'top' | 'panel';

/** The note button's box on screen. */
export interface CardRect {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
}

/** The box the card is placed in, on screen: the viewport, or the panel's padding box. */
export interface CardBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Where the card goes in its box: block start, inline start, width and greatest height. */
export interface CardPlace {
  readonly layer: CardLayer;
  readonly top: number;
  readonly start: number;
  readonly width: number;
  readonly maxHeight: number | null;
}

export const CARD_WIDTH = 420;
/** The least room between the card and the side of its box. */
export const CARD_EDGE = 8;
/** The room between the note button and the card. */
export const CARD_GAP = 4;

export function cardPlace(
  button: CardRect,
  box: CardBox,
  layer: CardLayer,
  rtl: boolean,
): CardPlace {
  return {
    layer,
    top: rtl ? box.top : button.bottom,
    start: button.left,
    width: CARD_WIDTH,
    maxHeight: null,
  };
}
