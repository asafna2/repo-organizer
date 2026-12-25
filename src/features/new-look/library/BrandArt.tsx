// D64: the brand mark of the new look, ported from the design: a vermilion square with an ink and
// a pale quarter circle and a white dot. Decorative; the brand name beside it is the text.
import type { ReactElement } from 'react';

export function BrandArt(): ReactElement {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className="rn-mark-art">
      <rect width="40" height="40" fill="#ff5b38" />
      <path d="M0 40A20 20 0 0 1 20 20V40Z" fill="#0b0e14" />
      <path d="M20 40V20a20 20 0 0 1 20 20Z" fill="#ffc9b8" />
      <circle cx="28.5" cy="11.5" r="6.5" fill="#fff" />
    </svg>
  );
}
