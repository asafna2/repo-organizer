// The drawing of the brand mark (D50), in its 32 by 32 box: one path between four squares. Code
// review L8: BrandMark.tsx draws it in the app and scripts/render-icons.ts draws the extension
// icons from it, so the two never part. A plain module with no import and no TypeScript beyond
// types, so Node runs the script with it as it is.

export interface BrandSquare {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface BrandMarkShape {
  /** The width and height of the box. */
  readonly box: number;
  readonly path: string;
  readonly pathOpacity: number;
  readonly pathWidth: number;
  readonly squares: readonly BrandSquare[];
}

export const BRAND_MARK: BrandMarkShape = {
  box: 32,
  path: 'M8.5 21.5 13.5 10.5 21.5 13.5 23.5 22',
  pathOpacity: 0.7,
  pathWidth: 1.4,
  squares: [
    { x: 6.5, y: 19.5, size: 4 },
    { x: 11, y: 8, size: 5 },
    { x: 20, y: 12, size: 3 },
    { x: 21.5, y: 20, size: 4 },
  ],
};
