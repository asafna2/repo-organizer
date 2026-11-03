// WCAG 2.x relative luminance and contrast ratio (NFR-09) for #RRGGBB colors.

export function relativeLuminance(hex: string): number {
  throw new Error(`not implemented: ${hex}`);
}

export function contrastRatio(foreground: string, background: string): number {
  throw new Error(`not implemented: ${foreground} ${background}`);
}
