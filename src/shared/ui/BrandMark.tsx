import type { ReactElement } from 'react';

export interface BrandMarkProps {
  /** Width and height in CSS pixels. */
  readonly size?: number;
}

export function BrandMark(props: BrandMarkProps): ReactElement {
  throw new Error(`not implemented: ${String(props.size)}`);
}
