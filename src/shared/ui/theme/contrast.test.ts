import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from './contrast';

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
