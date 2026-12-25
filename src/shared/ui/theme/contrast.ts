// WCAG 2.x relative luminance and contrast ratio (NFR-09) for #RRGGBB colors.

const HEX_COLOR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/** One sRGB channel, given as two hex digits, converted to linear light. */
function linearChannel(hexPair: string): number {
  const value = Number.parseInt(hexPair, 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const match = HEX_COLOR.exec(hex);
  if (match === null) {
    throw new RangeError(`Expected a #RRGGBB color, got "${hex}".`);
  }
  const [, red = '', green = '', blue = ''] = match;
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

// D64 (N8): the new look lays translucent fills and glass over surfaces and covers. A pair is
// checked on the opaque color the browser paints: the top color composited over what is under it
// (source-over in sRGB, as browsers blend by default).

export interface Rgba {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  /** 0 (clear) to 1 (opaque). */
  readonly alpha: number;
}

const RGBA_COLOR =
  /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+|1\.0+)\s*\)$/i;

function channel(text: string | undefined): number {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`Expected a #RRGGBB or rgba() color, got a channel of "${String(text)}".`);
  }
  return value;
}

/** Reads `#RRGGBB` (opaque) or `rgba(r, g, b, a)`. */
export function parseColor(color: string): Rgba {
  const hex = HEX_COLOR.exec(color);
  if (hex !== null) {
    const [, red = '', green = '', blue = ''] = hex;
    return {
      red: Number.parseInt(red, 16),
      green: Number.parseInt(green, 16),
      blue: Number.parseInt(blue, 16),
      alpha: 1,
    };
  }
  const rgba = RGBA_COLOR.exec(color);
  if (rgba === null) {
    throw new RangeError(`Expected a #RRGGBB or rgba() color, got "${color}".`);
  }
  const [, red, green, blue, alpha] = rgba;
  return { red: channel(red), green: channel(green), blue: channel(blue), alpha: Number(alpha) };
}

function hexOf({ red, green, blue }: Rgba): string {
  return `#${[red, green, blue]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

/**
 * The opaque #RRGGBB the browser paints for `colors`, laid from the first (on top) down to the
 * last, which must be opaque. Each layer lands on whole 8-bit channels, as on a page.
 */
export function composite(...colors: readonly [string, ...string[]]): string {
  const layers = colors.map(parseColor);
  const bottom = layers.at(-1);
  if (bottom === undefined || bottom.alpha !== 1) {
    throw new RangeError('The bottom color of a composite must be opaque.');
  }
  const painted = layers.slice(0, -1).reduceRight<Rgba>(
    (under, top) => ({
      red: Math.round(top.red * top.alpha + under.red * (1 - top.alpha)),
      green: Math.round(top.green * top.alpha + under.green * (1 - top.alpha)),
      blue: Math.round(top.blue * top.alpha + under.blue * (1 - top.alpha)),
      alpha: 1,
    }),
    bottom,
  );
  return hexOf(painted);
}
