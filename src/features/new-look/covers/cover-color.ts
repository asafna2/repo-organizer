// D64 (N6): the colors of the covers of the new look, a TypeScript port of the design's cover
// script (cook round 14, covers.mjs). Pure and deterministic: a cover's palette comes from the
// repository's full name only. Every library cover wears one navy family, its own hue washing
// the sky and the back layers; only the reminder of today wears the warm vermilion.

/** OKLCH to the nearest sRGB color as #rrggbb, clipping each channel, as the design does. */
export function oklch(lightness: number, chroma: number, hue: number): string {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const encode = (channel: number): number => {
    const value = Math.max(0, Math.min(1, channel));
    return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  };
  return `#${linear
    .map((channel) =>
      Math.round(encode(channel) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function channels(color: string): readonly number[] {
  return [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16));
}

/** `from` moved `amount` (0 to 1) of the way to `to`, channel by channel, rounded. */
export function mixColor(from: string, to: string, amount: number): string {
  const target = channels(to);
  return `#${channels(from)
    .map((value, index) =>
      Math.round(value + ((target[index] ?? value) - value) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** FNV-1a over the code points of `text`, as an unsigned 32-bit number. */
export function hashName(text: string): number {
  let hash = 2166136261;
  for (const character of text) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
  }
  return hash >>> 0;
}

/** Mulberry32: the same numbers in [0, 1) for the same seed. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Six hues spread over the cool family, chosen by the repository's name. */
export const COVER_HUES = [162, 182, 200, 216, 230, 244] as const;

export type CoverHue = (typeof COVER_HUES)[number];
export type CoverPaletteKey = `h${CoverHue}` | 'due';

export const LIBRARY_PALETTE_KEYS: readonly CoverPaletteKey[] = COVER_HUES.map(
  (hue) => `h${hue}` as const,
);

/** The four inks of a cover, deep to spark, and the two ends of its sky. */
export interface CoverPalette {
  readonly deep: string;
  readonly main: string;
  readonly light: string;
  readonly spark: string;
  readonly skyTop: string;
  readonly skyBottom: string;
}

function palette(deep: string, main: string, light: string, spark: string): CoverPalette {
  return Object.freeze({
    deep,
    main,
    light,
    spark,
    skyTop: mixColor(main, light, 0.5),
    skyBottom: mixColor(light, spark, 0.65),
  });
}

function libraryPalette(hue: CoverHue): CoverPalette {
  return palette(
    oklch(0.15, 0.035, 256),
    oklch(0.3, 0.055, 254),
    oklch(0.53, 0.07, (hue + 252) / 2),
    oklch(0.82, 0.09, hue),
  );
}

export const COVER_PALETTES: Readonly<Record<CoverPaletteKey, CoverPalette>> = Object.freeze({
  h162: libraryPalette(162),
  h182: libraryPalette(182),
  h200: libraryPalette(200),
  h216: libraryPalette(216),
  h230: libraryPalette(230),
  h244: libraryPalette(244),
  due: palette(
    oklch(0.38, 0.14, 30),
    oklch(0.56, 0.19, 34),
    oklch(0.68, 0.19, 38),
    oklch(0.83, 0.12, 50),
  ),
});

/** The library palette of a cover, from the hash of the repository's full name. */
export function libraryPaletteOf(seed: number): CoverPaletteKey {
  return `h${COVER_HUES[(seed >>> 7) % COVER_HUES.length] ?? COVER_HUES[0]}`;
}

/** Two tones for an owner's mark, from the owner's name, in the cool family of the covers. */
export function avatarTones(owner: string): readonly [string, string] {
  const hue = 172 + (hashName(owner.toLowerCase()) % 90);
  return [oklch(0.56, 0.11, hue), oklch(0.32, 0.08, hue + 16)];
}
