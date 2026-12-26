// D64 (N8, N11): every text and background pair of the new look meets WCAG AA (4.5:1) in both
// themes, and every focus ring and mark stands out at 3:1 (WCAG 1.4.11) where it sits. A
// translucent token is laid over the surface under it first. The text on a card's glass is checked
// over the lightest and the darkest colour a cover paints. No token is purple, violet, beige or
// cream.
import { describe, expect, it } from 'vitest';
import { composite, contrastRatio, parseColor } from '@/shared/ui/theme/contrast';
import { STICKER_TONES } from '@/shared/ui/theme/tokens';
import { COVER_EXTREMES, NEW_LOOK_TOKENS, NEW_LOOK_TONES, type NewLookTokens } from './tokens';

const AA = 4.5;
const NON_TEXT = 3;

type Token = keyof NewLookTokens;

/** A background as the browser paints it: its tokens from the top one down to an opaque one. */
type Layers = readonly [Token, ...Token[]];

function painted(tokens: NewLookTokens, layers: Layers): string {
  const [top, ...rest] = layers;
  return composite(tokens[top], ...rest.map((layer) => tokens[layer]));
}

/** A text color on its background; a translucent text color is laid over the background too. */
function ratioOf(color: string, background: string): number {
  return contrastRatio(composite(color, background), background);
}

/** The surfaces of the content panel and of the sheet and menus over it. */
const SURFACES: readonly Layers[] = [
  ['panel'],
  ['panelTop'],
  ['raised'],
  ['raisedHi'],
  ['overlay'],
  ['card'],
  ['tile', 'panelTop'],
  ['fill', 'panel'],
  ['fill', 'panelTop'],
  ['fillHi', 'panelTop'],
  ['pressed', 'fill', 'panelTop'],
  ['field', 'raised'],
];

/** The sidebar sits on the ground; its rows, its search, its tags and its foot lay fills on it. */
const SIDEBAR: readonly Layers[] = [
  ['ground'],
  ['current', 'ground'],
  ['fill', 'ground'],
  ['fillHi', 'ground'],
  ['field', 'ground'],
];

/** Where the vermilion shows as text and marks: the current row, the head, the sheet. */
const VERMILION: readonly Layers[] = [
  ['ground'],
  ['current', 'ground'],
  ['panel'],
  ['panelTop'],
  ['tile', 'panelTop'],
  ['raised'],
];

/** Where a tag pill sits: the sidebar, the panel and the sheet. */
const TAG_FIELDS: readonly Layers[] = [
  ['field', 'ground'],
  ['field', 'panel'],
  ['field', 'raised'],
];

/** it.each rows: the background's name, then its layers. */
function named(list: readonly Layers[]): readonly (readonly [string, Layers])[] {
  return list.map((layers) => [layers.join(' on '), layers]);
}

describe.each(['light', 'dark'] as const)('the %s theme of the new look', (theme) => {
  const tokens = NEW_LOOK_TOKENS[theme];
  const everywhere = named([...SURFACES, ...SIDEBAR]);

  it.each(everywhere)('keeps ink and ink-2 on %s at 4.5:1 or more', (_name, layers) => {
    const background = painted(tokens, layers);
    expect(ratioOf(tokens.ink, background)).toBeGreaterThanOrEqual(AA);
    expect(ratioOf(tokens.ink2, background)).toBeGreaterThanOrEqual(AA);
  });

  // A pressed button shows ink; the quiet ink-3 sits on the other surfaces and on the sidebar tags.
  const quiet = SURFACES.filter(([top]) => top !== 'pressed');

  it.each(named([...quiet, ['ground'], ['field', 'ground']]))(
    'keeps the quiet ink-3 on %s at 4.5:1 or more',
    (_name, layers) => {
      expect(ratioOf(tokens.ink3, painted(tokens, layers))).toBeGreaterThanOrEqual(AA);
    },
  );

  it.each(everywhere)('shows the focus ring on %s at 3:1 or more', (_name, layers) => {
    expect(contrastRatio(tokens.focus, painted(tokens, layers))).toBeGreaterThanOrEqual(NON_TEXT);
  });

  it.each(named(VERMILION))(
    'keeps the vermilion text at 4.5:1 and its mark at 3:1 on %s',
    (_name, layers) => {
      const background = painted(tokens, layers);
      expect(ratioOf(tokens.accent2, background)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(tokens.accent, background)).toBeGreaterThanOrEqual(NON_TEXT);
    },
  );

  it.each(named([['ground'], ['fill', 'ground'], ['panel'], ['raised']]))(
    'shows the good mark of the sync status on %s at 3:1 or more',
    (_name, layers) => {
      expect(contrastRatio(tokens.good, painted(tokens, layers))).toBeGreaterThanOrEqual(NON_TEXT);
    },
  );

  it('keeps the text of the ink button readable', () => {
    expect(ratioOf(tokens.onInk, tokens.ink)).toBeGreaterThanOrEqual(AA);
    // The vermilion itself carries icons only, like the brand mark (3:1).
    expect(ratioOf(tokens.accentInk, tokens.accent)).toBeGreaterThanOrEqual(NON_TEXT);
  });

  // Round 21: the current row's text and count are a deeper vermilion in light.
  it('keeps the text and count of the current row at 4.5:1 or more', () => {
    expect(
      ratioOf(tokens.currentInk, painted(tokens, ['current', 'ground'])),
    ).toBeGreaterThanOrEqual(AA);
  });

  // Round 18: the late count of the follow-up row is a tint on the sidebar's ground or row.
  it.each(named([['ground'], ['current', 'ground']]))(
    'keeps the late count on its tint over %s at 4.5:1 or more',
    (_name, layers) => {
      const tint = composite(tokens.lateFill, painted(tokens, layers));
      expect(ratioOf(tokens.lateText, tint)).toBeGreaterThanOrEqual(AA);
    },
  );

  it.each(STICKER_TONES)('shows the %s tag dot at 3:1 or more where tags sit', (tone) => {
    TAG_FIELDS.forEach((layers) => {
      const background = painted(tokens, layers);
      expect(contrastRatio(NEW_LOOK_TONES[theme][tone], background)).toBeGreaterThanOrEqual(
        NON_TEXT,
      );
    });
  });

  // N8: the glass of a card carries text over any part of any cover.
  describe.each(Object.entries(COVER_EXTREMES))('over the %s cover colour', (_name, cover) => {
    // Round 20: the glass of a card under the pointer too.
    const glass = (['glassTop', 'glassBottom', 'glassTopHover', 'glassBottomHover'] as const).map(
      (layer) => composite(tokens[layer], cover),
    );

    it.each(['onGlass', 'onGlass2', 'onGlass3', 'onGlassDue'] as const)(
      'keeps %s on the glass at 4.5:1 or more',
      (text) => {
        glass.forEach((background) => {
          expect(ratioOf(tokens[text], background)).toBeGreaterThanOrEqual(AA);
        });
      },
    );

    it('keeps the text of a tag on the glass at 4.5:1 or more', () => {
      glass.forEach((background) => {
        const pill = composite(tokens.glassFill, background);
        expect(ratioOf(tokens.onGlass, pill)).toBeGreaterThanOrEqual(AA);
        expect(ratioOf(tokens.onGlass2, pill)).toBeGreaterThanOrEqual(AA);
      });
    });

    // The tags sit at the foot of a card's body, where its glass is at its firmest.
    it('shows the tag dots on the foot of the glass at 3:1 or more', () => {
      const pill = composite(tokens.glassFill, tokens.glassBottom, cover);
      STICKER_TONES.forEach((tone) => {
        expect(contrastRatio(NEW_LOOK_TONES[theme][tone], pill), tone).toBeGreaterThanOrEqual(
          NON_TEXT,
        );
      });
    });

    it('keeps the text of a chip on the cover at 4.5:1 or more', () => {
      expect(ratioOf(tokens.onChip, composite(tokens.chip, cover))).toBeGreaterThanOrEqual(AA);
    });

    // Review E: a control of glass on the cover (the details' close button, the quick actions)
    // rings its focus in white inside its glass (styles/glass-focus.test.ts).
    it('shows the white focus ring on the chip glass at 3:1 or more', () => {
      const glass = composite(tokens.chip, cover);
      expect(contrastRatio('#ffffff', glass)).toBeGreaterThanOrEqual(NON_TEXT);
    });
  });
});

describe('the tag tones of the new look', () => {
  it.each(['light', 'dark'] as const)('has eight distinct tones in the %s theme', (theme) => {
    expect(new Set(Object.values(NEW_LOOK_TONES[theme])).size).toBe(8);
  });
});

interface Hsl {
  readonly hue: number;
  readonly saturation: number;
  readonly lightness: number;
}

function hueOf(r: number, g: number, b: number, max: number, delta: number): number {
  if (max === r) {
    return (((g - b) / delta + 6) % 6) * 60;
  }
  return max === g ? ((b - r) / delta + 2) * 60 : ((r - g) / delta + 4) * 60;
}

function hslOf(color: string): Hsl {
  const { red, green, blue } = parseColor(color);
  const [r, g, b] = [red / 255, green / 255, blue / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) {
    return { hue: 0, saturation: 0, lightness };
  }
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  return { hue: hueOf(r, g, b, max, delta), saturation, lightness };
}

const TOKEN_NAMES = Object.keys(NEW_LOOK_TOKENS.light) as Token[];

const EVERY_COLOR = (['light', 'dark'] as const).flatMap((theme) => [
  ...TOKEN_NAMES.map((name) => [`${theme} ${name}`, NEW_LOOK_TOKENS[theme][name]] as const),
  ...STICKER_TONES.map((tone) => [`${theme} tone ${tone}`, NEW_LOOK_TONES[theme][tone]] as const),
]);

// N11: no purple or violet, no beige or cream, in any token.
describe('the palette of the new look', () => {
  it('reads its colors as an HSL hue, saturation and lightness', () => {
    expect(hslOf('#FF0000')).toEqual({ hue: 0, saturation: 1, lightness: 0.5 });
    expect(hslOf('#00FF00').hue).toBe(120);
    expect(hslOf('#0000FF').hue).toBe(240);
    expect(hslOf('#808080').saturation).toBe(0);
  });

  it.each(EVERY_COLOR)('keeps %s (%s) away from purple and violet', (_name, color) => {
    const { hue, saturation } = hslOf(color);
    expect(saturation < 0.25 || hue < 255 || hue >= 320).toBe(true);
  });

  it.each(EVERY_COLOR)('keeps %s (%s) away from beige and cream', (_name, color) => {
    const { hue, saturation, lightness } = hslOf(color);
    expect(hue >= 25 && hue <= 65 && saturation >= 0.15 && lightness >= 0.8).toBe(false);
  });
});
