// Scaffold (try-out 2026-11-08): draws the extension icons; filled in by the next commit.

export const ICON_SIZES = [16, 32, 48, 128] as const;

/** The icon at `size` pixels as an SVG document. */
export function iconSvg(size: number): string {
  return `<svg width="${String(size)}"></svg>`;
}
