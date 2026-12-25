// D64 (N6): the cover of a repository in the new look, a TypeScript port of the design's cover
// script (cook round 14, covers.mjs): cut paper in one of five cuts, layers lighter at the back,
// each casting a soft shade on the layer behind (round 19: no light rim line along the edges),
// under one light from the top of the start side and a soft vignette. Round 22: a lighter first
// layer and a steeper fall to deep, and the sky band of a card or the sheet comes from the name.
// coverSpec is pure: the same full name always gives the same frozen spec. What the design drew
// per cover (its gradients and a blur filter on every layer) is shared here: every gradient a
// cover paints is drawn once per page by CoverDefs, and no cover carries an id or a filter.
import {
  COVER_PALETTES,
  hashName,
  LIBRARY_PALETTE_KEYS,
  libraryPaletteOf,
  mixColor,
  seededRandom,
  type CoverPalette,
  type CoverPaletteKey,
} from './cover-color';
import { COVER_CUTS, CUT_AMPLITUDE, CUT_LAYERS, edgeOf, type CoverCut } from './cover-edges';

interface VariantShape {
  readonly width: number;
  readonly height: number;
  /** Where the layers start and end, as shares of the height; from the name when left out. */
  readonly band?: readonly [number, number];
  readonly cut?: CoverCut;
  /** The reminder of today wears the warm palette. */
  readonly due: boolean;
}

export const COVER_VARIANTS = {
  card: { width: 320, height: 160, due: false },
  sheet: { width: 520, height: 220, due: false },
  due: { width: 640, height: 300, band: [0.4, 1.02], cut: 'dunes', due: true },
  banner: { width: 1100, height: 170, band: [0.08, 0.98], cut: 'dunes', due: false },
} as const satisfies Readonly<Record<string, VariantShape>>;

export type CoverVariant = keyof typeof COVER_VARIANTS;

/** Round 22: the sky bands a cover without its own takes, one per name. */
export const SKY_BANDS: readonly (readonly [number, number])[] = [
  [0.05, 0.66],
  [0.14, 0.66],
  [0.23, 0.66],
];

/** Where the layers of `fullName`'s cover start and end: the variant's own band, or the name's. */
export function coverBand(fullName: string, variant: CoverVariant): readonly [number, number] {
  const shape: VariantShape = COVER_VARIANTS[variant];
  const named = SKY_BANDS[hashName(`${fullName}#sky`) % SKY_BANDS.length] ?? [0.05, 0.66];
  return shape.band ?? named;
}

export function isCoverVariant(value: string): value is CoverVariant {
  return Object.hasOwn(COVER_VARIANTS, value);
}

export interface CoverLayer {
  /** The top edge, an open SVG path. */
  readonly edge: string;
  /** The edge closed down past the foot of the cover, the paper of the layer. */
  readonly area: string;
  readonly face: string;
  readonly foot: string;
  /** The shared gradient from face to foot. */
  readonly gradient: string;
}

export interface CoverSpec {
  readonly width: number;
  readonly height: number;
  readonly cut: CoverCut;
  readonly palette: CoverPaletteKey;
  /** The shared gradient of the sky. */
  readonly sky: string;
  readonly layers: readonly CoverLayer[];
}

export const COVER_LIGHT_ID = 'rn-cover-light';
export const COVER_VIGNETTE_ID = 'rn-cover-vignette';
export const COVER_GLOSS_ID = 'rn-cover-gloss';

const skyId = (palette: CoverPaletteKey): string => `rn-cover-sky-${palette}`;

const layerId = (palette: CoverPaletteKey, count: number, index: number): string =>
  `rn-cover-layer-${palette}-${String(count)}-${String(index)}`;

/** The face and foot of a layer: lighter and hazier at the back, deeper at the front. */
function layerColors(
  palette: CoverPalette,
  count: number,
  index: number,
): readonly [string, string] {
  const t = index / (count - 1);
  const face = mixColor(
    mixColor(palette.spark, palette.light, 0.2),
    palette.deep,
    Math.min(1, t ** 0.85),
  );
  return [face, mixColor(face, palette.deep, 0.55)];
}

/** A layer's colors and its shared gradient: one table for every palette and layer count. */
interface LayerTone {
  readonly face: string;
  readonly foot: string;
  readonly gradient: string;
}

const PALETTE_KEYS: readonly CoverPaletteKey[] = [...LIBRARY_PALETTE_KEYS, 'due'];

const LAYER_COUNTS = Array.from(new Set(Object.values(CUT_LAYERS))).toSorted((a, b) => a - b);

function tonesFor(key: CoverPaletteKey, count: number): readonly LayerTone[] {
  return Object.freeze(
    Array.from({ length: count }, (_, index): LayerTone => {
      const [face, foot] = layerColors(COVER_PALETTES[key], count, index);
      return Object.freeze({
        face,
        foot,
        gradient: layerId(key, count, index),
      });
    }),
  );
}

const LAYER_TONES: ReadonlyMap<string, readonly LayerTone[]> = new Map(
  PALETTE_KEYS.flatMap((key) =>
    LAYER_COUNTS.map((count) => [`${key} ${String(count)}`, tonesFor(key, count)] as const),
  ),
);

function layerTones(key: CoverPaletteKey, count: number): readonly LayerTone[] {
  return LAYER_TONES.get(`${key} ${String(count)}`) ?? tonesFor(key, count);
}

interface PaperInput {
  readonly random: () => number;
  readonly shape: VariantShape;
  readonly band: readonly [number, number];
  readonly cut: CoverCut;
  readonly key: CoverPaletteKey;
}

/** The layers of the cover. Draws from `random` in the order the design does. */
function paperLayers({ random, shape, band, cut, key }: PaperInput): readonly CoverLayer[] {
  const { width, height } = shape;
  const count = CUT_LAYERS[cut];
  const top = height * (band[0] + random() * 0.05);
  const step = (height * band[1] - top) / count;
  const turns = (cut === 'ripples' ? 2.4 : 0.9) + random() * 0.5;
  const amplitude = CUT_AMPLITUDE[cut] * height;
  const tilt = (random() < 0.5 ? -1 : 1) * (14 + random() * 12);
  // The design draws once for the position of its light, which never moves.
  random();
  const tones = layerTones(key, count);
  const foot = `L${String(width + 12)} ${String(height + 40)} L-12 ${String(height + 40)} Z`;
  return Array.from({ length: count }, (_, index): CoverLayer => {
    const t = index / (count - 1);
    const phase = random() * Math.PI * 2;
    const edge = edgeOf({
      cut,
      random,
      width,
      y: top + step * (index + 0.5),
      amplitude: amplitude * (1 - t * 0.3),
      turns: turns * (1 + index * 0.07),
      phase,
      tilt,
    });
    const tone = tones[index];
    if (tone === undefined) {
      throw new RangeError(`No colors for layer ${String(index)} of ${String(count)}.`);
    }
    return Object.freeze({ ...tone, edge, area: `${edge} ${foot}` });
  });
}

function buildSpec(fullName: string, variant: CoverVariant): CoverSpec {
  const shape: VariantShape = COVER_VARIANTS[variant];
  const seed = hashName(fullName);
  const key = shape.due ? 'due' : libraryPaletteOf(seed);
  const cut = shape.cut ?? COVER_CUTS[hashName(`${fullName}#shape`) % COVER_CUTS.length] ?? 'dunes';
  const band = coverBand(fullName, variant);
  const layers = paperLayers({ random: seededRandom(seed), shape, band, cut, key });
  return Object.freeze({
    width: shape.width,
    height: shape.height,
    cut,
    palette: key,
    sky: skyId(key),
    layers: Object.freeze(layers),
  });
}

/** Enough for every card a grid keeps around while it scrolls, and the open sheet. */
export const COVER_CACHE_LIMIT = 400;

// A bounded cache of frozen specs, least recently used first: a cache hit moves to the end.
const cache = new Map<string, CoverSpec>();

/** The frozen spec of the cover of `fullName`. */
export function coverSpec(fullName: string, variant: CoverVariant): CoverSpec {
  const key = `${variant} ${fullName}`;
  const cached = cache.get(key);
  const spec = cached ?? buildSpec(fullName, variant);
  /* eslint-disable functional/immutable-data -- the bounded cache is the one mutable store */
  cache.delete(key);
  cache.set(key, spec);
  const oldest = cache.size > COVER_CACHE_LIMIT ? cache.keys().next().value : undefined;
  if (oldest !== undefined) {
    cache.delete(oldest);
  }
  /* eslint-enable functional/immutable-data */
  return spec;
}

export function clearCoverCache(): void {
  // eslint-disable-next-line functional/immutable-data -- see the cache above
  cache.clear();
}

export function coverCacheSize(): number {
  return cache.size;
}

export interface CoverGradientStop {
  readonly offset: string;
  readonly color: string;
  readonly opacity?: string;
}

export interface CoverGradient {
  readonly id: string;
  /** A vertical linear gradient, or a radial one at its center and radius. */
  readonly radial?: { readonly cx: string; readonly cy: string; readonly r: string };
  readonly stops: readonly CoverGradientStop[];
}

function paletteGradients(key: CoverPaletteKey): readonly CoverGradient[] {
  const palette = COVER_PALETTES[key];
  const sky: CoverGradient = {
    id: skyId(key),
    stops: [
      { offset: '0', color: palette.skyTop },
      { offset: '1', color: palette.skyBottom },
    ],
  };
  const layers = LAYER_COUNTS.flatMap((count) =>
    layerTones(key, count).map((tone): CoverGradient => ({
      id: tone.gradient,
      stops: [
        { offset: '0', color: tone.face },
        { offset: '1', color: tone.foot },
      ],
    })),
  );
  return [sky, ...layers];
}

/** Every gradient a cover can paint, drawn once per page by CoverDefs. */
export const COVER_GRADIENTS: readonly CoverGradient[] = Object.freeze([
  ...PALETTE_KEYS.flatMap(paletteGradients),
  {
    id: COVER_LIGHT_ID,
    radial: { cx: '0.86', cy: '-0.05', r: '1.05' },
    stops: [
      { offset: '0', color: '#ffffff', opacity: '0.26' },
      { offset: '0.55', color: '#ffffff', opacity: '0.05' },
      { offset: '1', color: '#ffffff', opacity: '0' },
    ],
  },
  {
    id: COVER_VIGNETTE_ID,
    radial: { cx: '0.5', cy: '0.4', r: '0.8' },
    stops: [
      { offset: '0.55', color: '#02040a', opacity: '0' },
      { offset: '1', color: '#02040a', opacity: '0.32' },
    ],
  },
  {
    id: COVER_GLOSS_ID,
    stops: [
      { offset: '0', color: '#ffffff', opacity: '0.1' },
      { offset: '0.4', color: '#ffffff', opacity: '0' },
    ],
  },
]);
