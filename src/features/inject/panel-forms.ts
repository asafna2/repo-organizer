// What the small forms of the panel share (T7.08, T7.16): "+ Tag", "+ Link" and a link's title.
// A submit only stays on the page, since a page script can submit a form without a person and the
// browser then fires a trusted submit event: the request goes from the trusted click of the
// button. Escape closes a form like its Cancel button (code review M4).
import type { KeyboardEvent, SyntheticEvent } from 'react';

/** A submit only stays on the page; the request goes from the trusted click of the button. */
export function stayOnPage(event: SyntheticEvent): void {
  event.preventDefault();
}

/** Escape closes a form of the panel, like its Cancel button. */
export function closeOnEscape(close: () => void): (event: KeyboardEvent) => void {
  return (event) => {
    if (event.key === 'Escape') {
      close();
    }
  };
}
