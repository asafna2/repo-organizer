// @vitest-environment jsdom
// D60 (2026-11-13): the note card opens under the note button, from its inline-start edge (the
// right edge in Hebrew), and stays inside the window: in the top layer (the Popover API) it is
// fixed to the viewport; where the browser has no popovers it is absolute inside the panel. Code
// review M2: when the room under the note is short and the room over it larger, it opens over the
// note; else it ends inside the window and scrolls inside itself.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CARD_EDGE,
  CARD_GAP,
  CARD_MIN_HEIGHT,
  CARD_WIDTH,
  cardPlace,
  measureCard,
} from './note-card-place';

const WINDOW = { left: 0, top: 0, width: 1280, height: 800 };
const BUTTON = { left: 60, right: 400, top: 96, bottom: 120 };

afterEach(() => {
  document.body.replaceChildren();
});

describe('cardPlace', () => {
  it('puts the card under the button, from its start, 420px wide, in the top layer', () => {
    expect(CARD_WIDTH).toBe(420);
    expect(cardPlace(BUTTON, WINDOW, 'top', false, 800)).toEqual({
      layer: 'top',
      edge: 'top',
      offset: 120 + CARD_GAP,
      start: 60,
      width: 420,
      maxHeight: 800 - 120 - CARD_GAP - CARD_EDGE,
    });
  });

  it('measures the start from the right edge in Hebrew', () => {
    const button = { ...BUTTON, left: 880, right: 1220 };

    expect(cardPlace(button, WINDOW, 'top', true, 800).start).toBe(60);
  });

  it('keeps the card inside the window at its far edge, in both directions', () => {
    const box = { ...WINDOW, width: 1000 };
    const far = 1000 - 420 - CARD_EDGE;

    expect(cardPlace({ ...BUTTON, left: 900, right: 990 }, box, 'top', false, 800).start).toBe(far);
    expect(cardPlace({ ...BUTTON, left: 10, right: 100 }, box, 'top', true, 800).start).toBe(far);
  });

  it('narrows the card in a narrow window, with an edge on each side', () => {
    const narrow = { ...WINDOW, width: 360 };
    const place = cardPlace({ ...BUTTON, left: 30, right: 200 }, narrow, 'top', false, 800);

    expect(place.width).toBe(360 - 2 * CARD_EDGE);
    expect(place.start).toBe(CARD_EDGE);
  });

  it('opens over the note when the room under it is short and the room over it larger', () => {
    const low = { ...BUTTON, top: 736, bottom: 760 };

    expect(cardPlace(low, WINDOW, 'top', false, 800)).toEqual({
      layer: 'top',
      edge: 'bottom',
      offset: 800 - 736 + CARD_GAP,
      start: 60,
      width: 420,
      maxHeight: 736 - CARD_GAP - CARD_EDGE,
    });
  });

  it('ends inside the window when neither side has the room, on the larger side', () => {
    const short = { ...WINDOW, height: 200 };
    const middle = { ...BUTTON, top: 70, bottom: 94 };

    const place = cardPlace(middle, short, 'top', false, 200);

    expect(CARD_MIN_HEIGHT).toBe(120);
    expect(place.edge).toBe('top');
    expect(place.maxHeight).toBe(200 - 94 - CARD_GAP - CARD_EDGE);
    expect(place.offset + place.maxHeight).toBeLessThanOrEqual(200 - CARD_EDGE);
  });

  it('places the card inside the panel where there is no top layer, and in the window', () => {
    const panel = { left: 32, top: 200, width: 1214, height: 68 };
    const button = { left: 60, right: 400, top: 242, bottom: 266 };

    expect(cardPlace(button, panel, 'panel', false, 800)).toEqual({
      layer: 'panel',
      edge: 'top',
      offset: 66 + CARD_GAP,
      start: 28,
      width: 420,
      maxHeight: 800 - 266 - CARD_GAP - CARD_EDGE,
    });
    const right = { ...button, left: 878, right: 1218 };
    expect(cardPlace(right, panel, 'panel', true, 800).start).toBe(28);
    const low = { ...button, top: 736, bottom: 760 };
    expect(cardPlace(low, { ...panel, top: 694 }, 'panel', false, 800)).toMatchObject({
      edge: 'bottom',
      offset: 694 + 68 - 736 + CARD_GAP,
    });
  });
});

/** jsdom lays nothing out: `element`'s box on screen and its inner sizes, as a browser gives them. */
function laidOut(element: HTMLElement, box: DOMRect, inner?: readonly [number, number]): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(box);
  if (inner !== undefined) {
    // eslint-disable-next-line functional/immutable-data -- jsdom has no layout to measure.
    Object.defineProperties(element, {
      clientLeft: { configurable: true, value: 1 },
      clientTop: { configurable: true, value: 1 },
      clientWidth: { configurable: true, value: inner[0] },
      clientHeight: { configurable: true, value: inner[1] },
    });
  }
}

/** A note button in a panel in a frame of direction `dir`, all laid out. */
function noteIn(dir: 'ltr' | 'rtl'): HTMLButtonElement {
  const frame = document.createElement('div');
  frame.setAttribute('dir', dir);
  const panel = document.createElement('section');
  panel.setAttribute('class', 'ro-panel');
  const button = document.createElement('button');
  panel.append(button);
  frame.append(panel);
  document.body.append(frame);
  laidOut(panel, new DOMRect(32, 200, 1216, 70), [1214, 68]);
  laidOut(button, new DOMRect(880, 242, 340, 24));
  return button;
}

// Code review L12: what measureCard reads in a page: the direction of the frame, and the panel's
// padding box where the browser has no popovers (jsdom), the viewport where it has them.
describe('measureCard', () => {
  it('measures a Hebrew note in the panel from the right edge of its padding box', () => {
    expect(measureCard(noteIn('rtl'))).toMatchObject({
      layer: 'panel',
      edge: 'top',
      offset: 266 - 201 + CARD_GAP,
      start: 33 + 1214 - 1220,
    });
  });

  it('measures an English note from the left edge', () => {
    const button = noteIn('ltr');
    laidOut(button, new DOMRect(60, 242, 340, 24));

    expect(measureCard(button).start).toBe(60 - 33);
  });

  it('places the card against the viewport where the browser has the Popover API', () => {
    const button = noteIn('rtl');
    laidOut(button, new DOMRect(500, 242, 340, 24));
    // eslint-disable-next-line functional/immutable-data -- jsdom has no Popover API: play one.
    Object.defineProperty(button, 'showPopover', { configurable: true, value: vi.fn() });

    expect(measureCard(button)).toMatchObject({
      layer: 'top',
      edge: 'top',
      offset: 266 + CARD_GAP,
      start: window.innerWidth - 840,
    });
  });
});
