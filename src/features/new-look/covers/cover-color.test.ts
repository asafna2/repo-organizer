// D64 (N6): the colors of the covers, ported from the design's cover script: OKLCH ramps in one
// cool family (six hues chosen by the repository's name) and the warm vermilion of the reminder.
import { describe, expect, it } from 'vitest';
import { REFERENCE_AVATARS } from '../../../../tests/fixtures/new-look-covers';
import { composite, relativeLuminance } from '@/shared/ui/theme/contrast';
import { COVER_EXTREMES } from '../tokens';
import {
  avatarTones,
  COVER_HUES,
  COVER_PALETTES,
  hashName,
  LIBRARY_PALETTE_KEYS,
  libraryPaletteOf,
  mixColor,
  oklch,
  seededRandom,
} from './cover-color';
import { CUT_LAYERS } from './cover-edges';

describe('oklch', () => {
  it('turns OKLCH into the sRGB hex of the design', () => {
    expect(oklch(0.15, 0.035, 256)).toBe('#030b1a');
    expect(oklch(0.3, 0.055, 254)).toBe('#192f49');
    expect(oklch(0.38, 0.14, 30)).toBe('#7c140a');
    expect(oklch(0.83, 0.12, 50)).toBe('#ffb07f');
  });

  it('clips colors outside sRGB instead of wrapping them', () => {
    expect(oklch(1, 0, 0)).toBe('#ffffff');
    expect(oklch(0, 0, 0)).toBe('#000000');
    expect(oklch(0.7, 0.4, 145)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('mixColor', () => {
  it('moves each channel toward the second color and rounds it', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixColor('#102030', '#102030', 0.3)).toBe('#102030');
    expect(mixColor('#ff0000', '#0000ff', 0.25)).toBe('#bf0040');
  });
});

describe('hashName', () => {
  it('is FNV-1a over the code points of the name', () => {
    expect(hashName('')).toBe(2166136261);
    expect(hashName('a')).toBe(0xe40c292c);
    expect(hashName('foobar')).toBe(0xbf9cf968);
  });

  it('reads a character outside the BMP as one code point, not as two halves', () => {
    const fnv = (codes: readonly number[]): number =>
      codes.reduce((hash, code) => Math.imul(hash ^ code, 16777619), 2166136261) >>> 0;
    expect(hashName('\u{1D538}')).toBe(fnv([0x1d538]));
    expect(hashName('\u{1D538}')).not.toBe(fnv([0xd835, 0xdd38]));
  });
});

describe('seededRandom', () => {
  it('gives the same numbers in [0, 1) for the same seed', () => {
    const first = seededRandom(42);
    const again = seededRandom(42);
    const numbers = Array.from({ length: 50 }, () => first());
    expect(Array.from({ length: 50 }, () => again())).toEqual(numbers);
    expect(numbers.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(numbers).size).toBe(50);
  });
});

describe('the cover palettes', () => {
  it('has one palette per hue and one for the reminder', () => {
    expect(LIBRARY_PALETTE_KEYS).toEqual(COVER_HUES.map((hue) => `h${String(hue)}`));
    expect(Object.keys(COVER_PALETTES).sort()).toEqual([...LIBRARY_PALETTE_KEYS, 'due'].sort());
  });

  it('picks the hue from the name, as the design does', () => {
    const keys = new Set(
      Array.from({ length: 400 }, (_, index) => libraryPaletteOf(hashName(`o/r${String(index)}`))),
    );
    expect(keys.size).toBe(COVER_HUES.length);
    expect(libraryPaletteOf(0)).toBe('h162');
    expect(libraryPaletteOf(128)).toBe('h182');
  });

  it('keeps the reminder in the warm vermilion of the design', () => {
    const due = COVER_PALETTES.due;
    expect([due.deep, due.main, due.light, due.spark]).toEqual([
      '#7c140a',
      '#cb3814',
      '#f56333',
      '#ffb07f',
    ]);
  });

  // N8: tokens.ts checks the text on a card's glass over these two colors.
  it.each(LIBRARY_PALETTE_KEYS)(
    'keeps every color of %s between the lightest and the darkest cover color',
    (key) => {
      const palette = COVER_PALETTES[key];
      const layers = [...new Set(Object.values(CUT_LAYERS))].flatMap((count) =>
        Array.from({ length: count }, (_, index) => {
          const t = index / (count - 1);
          const face = mixColor(
            mixColor(palette.spark, palette.light, 0.2),
            palette.deep,
            Math.min(1, t ** 0.85),
          );
          return [face, mixColor(face, palette.deep, 0.55)];
        }).flat(),
      );
      const lightest = relativeLuminance(COVER_EXTREMES.lightest);
      const darkest = relativeLuminance(COVER_EXTREMES.darkest);
      [palette.spark, palette.skyTop, palette.skyBottom, ...layers].forEach((color) => {
        const lit = composite('rgba(255, 255, 255, 0.1)', color);
        const dim = composite('rgba(2, 4, 10, 0.32)', color);
        expect(relativeLuminance(lit), color).toBeLessThanOrEqual(lightest);
        expect(relativeLuminance(dim), color).toBeGreaterThanOrEqual(darkest);
      });
    },
  );
});

describe('avatarTones', () => {
  it.each(REFERENCE_AVATARS.map((avatar) => [avatar.owner, avatar.tones] as const))(
    'gives %s the two tones of the design',
    (owner, tones) => {
      expect(avatarTones(owner)).toEqual(tones);
    },
  );

  it('ignores the case of the owner', () => {
    expect(avatarTones('Vercel')).toEqual(avatarTones('vercel'));
  });
});
