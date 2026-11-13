// D60 (2026-11-13): the note card opens under the note button, from its inline-start edge (the
// right edge in Hebrew), and stays inside the window: in the top layer (the Popover API) it is
// fixed to the viewport; where the browser has no popovers it is absolute inside the panel.
import { describe, expect, it } from 'vitest';
import { CARD_EDGE, CARD_GAP, CARD_WIDTH, cardPlace } from './note-card-place';

const WINDOW = { left: 0, top: 0, width: 1280, height: 800 };
const BUTTON = { left: 60, right: 400, bottom: 120 };

describe('cardPlace', () => {
  it('puts the card under the button, from its start, 420px wide, in the top layer', () => {
    expect(CARD_WIDTH).toBe(420);
    expect(cardPlace(BUTTON, WINDOW, 'top', false)).toEqual({
      layer: 'top',
      top: 120 + CARD_GAP,
      start: 60,
      width: 420,
      maxHeight: 800 - 120 - CARD_GAP - CARD_EDGE,
    });
  });

  it('measures the start from the right edge in Hebrew', () => {
    const button = { left: 880, right: 1220, bottom: 120 };

    expect(cardPlace(button, WINDOW, 'top', true).start).toBe(60);
  });

  it('keeps the card inside the window at its far edge, in both directions', () => {
    const box = { ...WINDOW, width: 1000 };
    const far = 1000 - 420 - CARD_EDGE;

    expect(cardPlace({ left: 900, right: 990, bottom: 120 }, box, 'top', false).start).toBe(far);
    expect(cardPlace({ left: 10, right: 100, bottom: 120 }, box, 'top', true).start).toBe(far);
  });

  it('narrows the card in a narrow window, with an edge on each side', () => {
    const place = cardPlace(
      { left: 30, right: 200, bottom: 200 },
      { ...WINDOW, width: 360 },
      'top',
      false,
    );

    expect(place.width).toBe(360 - 2 * CARD_EDGE);
    expect(place.start).toBe(CARD_EDGE);
  });

  it('gives a card low in the window room to scroll, never less than a few lines', () => {
    expect(cardPlace({ ...BUTTON, bottom: 760 }, WINDOW, 'top', false).maxHeight).toBe(120);
  });

  it('places the card inside the panel where there is no top layer', () => {
    const panel = { left: 32, top: 200, width: 1214, height: 68 };
    const button = { left: 60, right: 400, bottom: 266 };

    expect(cardPlace(button, panel, 'panel', false)).toEqual({
      layer: 'panel',
      top: 66 + CARD_GAP,
      start: 28,
      width: 420,
      maxHeight: null,
    });
    expect(cardPlace({ left: 878, right: 1218, bottom: 266 }, panel, 'panel', true).start).toBe(28);
  });
});
