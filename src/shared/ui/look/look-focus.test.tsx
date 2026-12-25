import { afterEach, describe, expect, it } from 'vitest';
import { LOOK_FOCUS_ATTRIBUTE, moveLookFocus, requestLookFocus } from './look-focus';

/** A page with a button at each of the given places. */
function pageWith(places: readonly string[]): HTMLElement {
  const root = document.createElement('div');
  places.forEach((place) => {
    const button = document.createElement('button');
    button.setAttribute(LOOK_FOCUS_ATTRIBUTE, place);
    button.append(place);
    root.append(button);
  });
  document.body.append(root);
  return root;
}

afterEach(() => {
  moveLookFocus(document.createElement('div'));
  document.body.replaceChildren();
});

describe('moveLookFocus', () => {
  it('does nothing until a switch asks for the focus', () => {
    const root = pageWith(['menu']);

    expect(moveLookFocus(root)).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('gives the focus back to the same place when it is still on the page (the settings)', () => {
    const root = pageWith(['settings', 'menu']);
    requestLookFocus('settings');

    expect(moveLookFocus(root)).toBe(true);

    expect(document.activeElement?.getAttribute(LOOK_FOCUS_ATTRIBUTE)).toBe('settings');
  });

  it.each([
    ['menu', 'header'],
    ['header', 'menu'],
  ] as const)('moves from the %s of one look to the %s of the other', (from, to) => {
    const root = pageWith([to]);
    requestLookFocus(from);

    expect(moveLookFocus(root)).toBe(true);

    expect(document.activeElement?.getAttribute(LOOK_FOCUS_ATTRIBUTE)).toBe(to);
  });

  it('uses the request up, also when no place is found', () => {
    requestLookFocus('menu');
    expect(moveLookFocus(pageWith([]))).toBe(false);

    const root = pageWith(['header']);
    expect(moveLookFocus(root)).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });
});
