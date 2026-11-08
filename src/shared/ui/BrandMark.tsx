import type { ReactElement } from 'react';
import { BRAND_MARK } from './brand-mark-shape';

export interface BrandMarkProps {
  /** Width and height in CSS pixels. */
  readonly size?: number;
}

/**
 * The brand mark (D50): marks in the inverted ink on an inverted square, so it flips with the
 * theme. Never in the highlight color. Decorative: the app name next to it carries the meaning.
 * Code review L8: the drawing is the shared shape (brand-mark-shape.ts) of the extension icons.
 */
export function BrandMark({ size = 38 }: BrandMarkProps): ReactElement {
  const { box, path, pathOpacity, pathWidth, squares } = BRAND_MARK;
  return (
    <svg
      viewBox={`0 0 ${String(box)} ${String(box)}`}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className="flex-none"
    >
      <rect width={box} height={box} className="fill-(--ro-inv-bg)" />
      <path
        d={path}
        fill="none"
        strokeOpacity={pathOpacity}
        strokeWidth={pathWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
        className="stroke-(--ro-inv-ink)"
      />
      <g className="fill-(--ro-inv-ink)">
        {squares.map(({ x, y, size: side }) => (
          <rect key={`${String(x)},${String(y)}`} x={x} y={y} width={side} height={side} />
        ))}
      </g>
    </svg>
  );
}
