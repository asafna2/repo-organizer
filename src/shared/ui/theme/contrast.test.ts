import { describe, expect, it } from 'vitest';
import { composite, contrastRatio, parseColor, relativeLuminance } from './contrast';

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBe(1);
  });

  it('accepts lower-case hex digits', () => {
    expect(relativeLuminance('#ffffff')).toBe(1);
  });

  it.each(['#FFF', 'FFFFFF', '#GGGGGG', '#FFFFFF00', ''])('rejects %j', (value) => {
    expect(() => relativeLuminance(value)).toThrow(/#RRGGBB/);
  });
});

describe('contrastRatio', () => {
  it('is 21:1 for black on white, in either order', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 10);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 10);
  });

  it('is 1:1 for a color on itself', () => {
    expect(contrastRatio('#4D4D4D', '#4D4D4D')).toBe(1);
  });

  it('matches the known WCAG value for #777777 on white', () => {
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });
});

// D64 (N8): the new look lays translucent fills and glass over surfaces and covers; a pair is
// checked on the opaque color the browser paints, the top color composited over the bottom one.
describe('parseColor', () => {
  it('reads #RRGGBB as an opaque color and rgba() with its alpha', () => {
    expect(parseColor('#0A0e16')).toEqual({ red: 10, green: 14, blue: 22, alpha: 1 });
    expect(parseColor('rgba(255, 255, 255, 0.055)')).toEqual({
      red: 255,
      green: 255,
      blue: 255,
      alpha: 0.055,
    });
    expect(parseColor('rgba(6,8,14,.58)')).toEqual({ red: 6, green: 8, blue: 14, alpha: 0.58 });
  });

  it.each(['red', '#FFF', 'rgb(1, 2, 3)', 'rgba(256, 0, 0, 1)', 'rgba(0, 0, 0, 1.5)', ''])(
    'rejects %j',
    (value) => {
      expect(() => parseColor(value)).toThrow(/#RRGGBB or rgba/);
    },
  );
});

describe('composite', () => {
  it('lays a translucent color over an opaque one, as the browser paints it', () => {
    expect(composite('rgba(255, 255, 255, 0.5)', '#000000')).toBe('#808080');
    expect(composite('rgba(0, 0, 0, 0)', '#123456')).toBe('#123456');
    expect(composite('rgba(10, 14, 22, 0.08)', '#F7F8FA')).toBe('#E4E5E8');
  });

  it('keeps an opaque top color as it is', () => {
    expect(composite('#ABCDEF', '#000000')).toBe('#ABCDEF');
  });

  it('lays several colors from the top one down to the opaque one at the bottom', () => {
    expect(composite('rgba(255, 255, 255, 0.5)', 'rgba(0, 0, 0, 0.5)', '#FFFFFF')).toBe(
      composite('rgba(255, 255, 255, 0.5)', composite('rgba(0, 0, 0, 0.5)', '#FFFFFF')),
    );
  });

  it('needs an opaque color at the bottom', () => {
    expect(() => composite('#FFFFFF', 'rgba(0, 0, 0, 0.5)')).toThrow(/opaque/);
  });
});
