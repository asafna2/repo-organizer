// Square icons of the injected UI that the shared set (shared/ui/icons.tsx) does not have. They
// are decorative: the button around each carries the name.
import type { ReactElement } from 'react';

export function EyeOffIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" strokeWidth={2}>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.2A9.7 9.7 0 0 1 12 6c5 0 8.5 4.5 9.5 6-.5.8-1.6 2.2-3.1 3.5M6.6 7.7C4.6 9 3.2 10.9 2.5 12c1 1.5 4.5 6 9.5 6 1.6 0 3-.4 4.3-1.1" />
      <path d="M9.9 10a3 3 0 0 0 4.1 4.1" />
    </svg>
  );
}

export function PlusIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" strokeWidth={2.6}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** A square sheet with lines: the note of the note row and its card (D60; the text names it). */
export function NoteIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      strokeWidth={2}
      strokeLinecap="square"
      strokeLinejoin="miter"
    >
      <path d="M5 4h14v16H5z" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </svg>
  );
}

/**
 * D65: the extension's brand mark in the panel's head, the shapes of the new look's mark (D64,
 * BrandArt.tsx) colored by the panel's palette: bright in GitHub's dark mode, its own colors in the
 * light. Decorative; the brand name beside it is the text.
 */
export function PanelBrandMark(): ReactElement {
  return (
    <span className="ro-brand-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" focusable="false" className="ro-brand-art">
        <rect className="ro-brand-a" width="40" height="40" />
        <path className="ro-brand-b" d="M0 40A20 20 0 0 1 20 20V40Z" />
        <path className="ro-brand-c" d="M20 40V20a20 20 0 0 1 20 20Z" />
        <circle className="ro-brand-d" cx="28.5" cy="11.5" r="6.5" />
      </svg>
    </span>
  );
}
