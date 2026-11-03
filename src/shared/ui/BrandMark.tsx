import type { ReactElement } from 'react';

export interface BrandMarkProps {
  /** Width and height in CSS pixels. */
  readonly size?: number;
}

/**
 * The brand mark (D50): marks in the inverted ink on an inverted square, so it flips with the
 * theme. Never in the highlight color. Decorative: the app name next to it carries the meaning.
 */
export function BrandMark({ size = 38 }: BrandMarkProps): ReactElement {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className="flex-none"
    >
      <rect width="32" height="32" className="fill-(--ro-inv-bg)" />
      <path
        d="M8.5 21.5 13.5 10.5 21.5 13.5 23.5 22"
        fill="none"
        strokeOpacity={0.7}
        strokeWidth={1.4}
        strokeLinecap="square"
        strokeLinejoin="miter"
        className="stroke-(--ro-inv-ink)"
      />
      <g className="fill-(--ro-inv-ink)">
        <rect x="6.5" y="19.5" width="4" height="4" />
        <rect x="11" y="8" width="5" height="5" />
        <rect x="20" y="12" width="3" height="3" />
        <rect x="21.5" y="20" width="4" height="4" />
      </g>
    </svg>
  );
}
