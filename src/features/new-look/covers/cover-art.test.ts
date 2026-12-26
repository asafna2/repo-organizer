// D64 (N6): the covers of the new look are a TypeScript port of the design's cover script. They
// are pure and deterministic, from the repository's full name only, and draw the same layers as
// the design for the reference names. Each spec is frozen and shared through a small cache.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { REFERENCE_COVERS } from '../../../../tests/fixtures/new-look-covers';
import {
  clearCoverCache,
  COVER_CACHE_LIMIT,
  COVER_GRADIENTS,
  COVER_VARIANTS,
  coverBand,
  coverCacheSize,
  coverSpec,
  isCoverVariant,
  SKY_BANDS,
  type CoverVariant,
} from './cover-art';
import { COVER_PALETTES } from './cover-color';

const digest = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 16);

afterEach(() => {
  clearCoverCache();
});

describe('coverSpec', () => {
  it.each(REFERENCE_COVERS.map((cover) => [cover.name, cover.variant, cover] as const))(
    'draws %s (%s) as the design does',
    (name, variant, reference) => {
      if (!isCoverVariant(variant)) {
        throw new Error(`Unknown variant ${variant}`);
      }
      const spec = coverSpec(name, variant);
      const palette = COVER_PALETTES[spec.palette];

      expect(spec.cut).toBe(reference.cut);
      expect([spec.width, spec.height]).toEqual(reference.size);
      expect([palette.skyTop, palette.skyBottom]).toEqual(reference.sky);
      expect(spec.layers.map((layer) => [layer.face, layer.foot, digest(layer.edge)])).toEqual(
        reference.layers,
      );
    },
  );

  it('gives the same cover for the same name, every time', () => {
    const first = coverSpec('excalidraw/excalidraw', 'card');
    clearCoverCache();
    const again = coverSpec('excalidraw/excalidraw', 'card');

    expect(again).toEqual(first);
    expect(again).not.toBe(first);
  });

  it('gives different covers to different names', () => {
    const names = ['a/one', 'a/two', 'b/one', 'b/two', 'c/three'];
    const edges = new Set(names.map((name) => coverSpec(name, 'card').layers[0]?.edge));
    expect(edges.size).toBe(names.length);
  });

  it('freezes the spec, so a card can share it', () => {
    const spec = coverSpec('vercel/next.js', 'sheet');
    expect(Object.isFrozen(spec)).toBe(true);
    expect(Object.isFrozen(spec.layers)).toBe(true);
    expect(spec.layers.every((layer) => Object.isFrozen(layer))).toBe(true);
  });

  it('draws every variant at its size, the reminder in its own warm palette', () => {
    (Object.keys(COVER_VARIANTS) as CoverVariant[]).forEach((variant) => {
      const spec = coverSpec('ollama/ollama', variant);
      expect([spec.width, spec.height]).toEqual([
        COVER_VARIANTS[variant].width,
        COVER_VARIANTS[variant].height,
      ]);
      expect(spec.palette === 'due').toBe(variant === 'due');
    });
  });

  it('takes the sky of a card or the sheet from the name, one of three (round 22)', () => {
    const names = REFERENCE_COVERS.map((cover) => cover.name);
    const bands = names.map((name) => coverBand(name, 'card'));

    expect(bands.every((band) => SKY_BANDS.includes(band))).toBe(true);
    expect(new Set(bands).size).toBe(SKY_BANDS.length);
    expect(names.map((name) => coverBand(name, 'sheet'))).toEqual(bands);
    // The reminder of today and the banner keep their own bands.
    expect(names.every((name) => coverBand(name, 'due') === COVER_VARIANTS.due.band)).toBe(true);
    expect(coverBand('ollama/ollama', 'banner')).toBe(COVER_VARIANTS.banner.band);
  });

  it.each(['', ' ', 'a'.repeat(500), 'owner/name with spaces', 'שם/ריפו', 'x/\u{1D538}'])(
    'draws finite numbers only, even for %j',
    (name) => {
      (Object.keys(COVER_VARIANTS) as CoverVariant[]).forEach((variant) => {
        const spec = coverSpec(name, variant);
        expect(spec.layers.length).toBeGreaterThanOrEqual(4);
        spec.layers.forEach((layer) => {
          expect(layer.edge).toMatch(/^M-?\d/);
          expect(layer.edge).not.toMatch(/NaN|Infinity|undefined/);
          expect(layer.face).toMatch(/^#[0-9a-f]{6}$/);
          expect(layer.gradient).toMatch(/^rn-cover-[\w-]+$/);
        });
      });
    },
  );

  it('uses only gradients the shared defs draw', () => {
    const ids = new Set(COVER_GRADIENTS.map((gradient) => gradient.id));
    REFERENCE_COVERS.forEach(({ name, variant }) => {
      if (!isCoverVariant(variant)) {
        return;
      }
      const spec = coverSpec(name, variant);
      expect(ids.has(spec.sky)).toBe(true);
      spec.layers.forEach((layer) => {
        expect(ids.has(layer.gradient)).toBe(true);
      });
    });
    expect(ids.size).toBe(COVER_GRADIENTS.length);
  });
});

describe('the cover cache', () => {
  it('hands back the same spec while it is cached', () => {
    expect(coverSpec('a/b', 'card')).toBe(coverSpec('a/b', 'card'));
  });

  it('keeps no more than its limit, dropping the least recently used first', () => {
    const dropped = coverSpec('owner/first', 'card');
    const kept = coverSpec('owner/kept', 'card');
    Array.from({ length: COVER_CACHE_LIMIT + 50 }, (_, index) => {
      if (index % 10 === 0) {
        coverSpec('owner/kept', 'card');
      }
      return coverSpec(`owner/repo-${String(index)}`, 'card');
    });

    expect(coverCacheSize()).toBe(COVER_CACHE_LIMIT);
    expect(coverSpec('owner/kept', 'card')).toBe(kept);
    const again = coverSpec('owner/first', 'card');
    expect(again).not.toBe(dropped);
    expect(again).toEqual(dropped);
  });

  // The grid of the new look draws thousands of covers as it scrolls (N6): about 0.06 ms a cover
  // here, 0.1 ms with coverage on. The best of three rounds of 3,000 new names keeps the check
  // steady while the other test files run beside it (a full coverage run took 3.3 s for the
  // 10,000 of one round); a slower drawing slows every round.
  it('draws a cover in under 0.3 ms, 10,000 in three seconds', () => {
    const round = (run: number): number => {
      const start = performance.now();
      Array.from({ length: 3000 }, (_, index) =>
        coverSpec(`owner-${String(run)}-${String(index)}/r`, 'card'),
      );
      return performance.now() - start;
    };
    expect(Math.min(round(0), round(1), round(2))).toBeLessThan(900);
  }, 15_000);
});
