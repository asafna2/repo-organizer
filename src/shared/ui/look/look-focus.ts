// D64: after a switch between the looks, the focus goes to the matching control of the other look,
// so a keyboard user is not left on the page's body. A switch says where it was pressed; once the
// new look is on the page, the same place takes the focus if it is still there (the settings page,
// or the header of a page both looks share), else its counterpart: the brand row's menu button of
// the new look for the header of the original one, and the other way round.

export type LookPlace = 'menu' | 'header' | 'settings';

export const LOOK_FOCUS_ATTRIBUTE = 'data-look-focus';

const COUNTERPART: Readonly<Record<LookPlace, LookPlace>> = {
  menu: 'header',
  header: 'menu',
  settings: 'settings',
};

/** The place of the last switch, until the other look takes the focus. */
const handoff: { current: LookPlace | null } = { current: null };

export function requestLookFocus(place: LookPlace): void {
  handoff.current = place;
}

function placeIn(root: ParentNode, place: LookPlace): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[${LOOK_FOCUS_ATTRIBUTE}="${place}"]`);
}

/** Moves the focus for a pending switch; true when it did. The request is used up either way. */
export function moveLookFocus(root: ParentNode = document): boolean {
  const place = handoff.current;
  handoff.current = null;
  if (place === null) {
    return false;
  }
  const target = placeIn(root, place) ?? placeIn(root, COUNTERPART[place]);
  target?.focus();
  return target !== null;
}
