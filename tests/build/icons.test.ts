// Try-out 2026-11-08 (T10.05's icons brought forward): Chrome showed the letter "R" for the
// extension in its list and in the toolbar. The icons are the brand mark (D50, BrandMark.tsx: the
// inverted square with its marks, never the highlight) as PNG files at the four sizes Chrome uses,
// in public/icon/<size>.png, where WXT finds them and lists them in every built manifest
// (`icons`; the toolbar falls back to them). scripts/render-icons.ts draws them again.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICON_SIZES, iconSvg } from '../../scripts/render-icons.ts';
import { BRAND_MARK } from '../../src/shared/ui/brand-mark-shape.ts';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function iconBytes(size: number): Buffer {
  return readFileSync(new URL(`../../public/icon/${String(size)}.png`, import.meta.url));
}

describe('extension icons', () => {
  it('come at the four sizes Chrome uses', () => {
    expect(ICON_SIZES).toEqual([16, 32, 48, 128]);
  });

  it.each(ICON_SIZES)('has a %ipx PNG where WXT finds it', (size) => {
    const bytes = iconBytes(size);

    expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    // The IHDR chunk comes first: width and height after its length and type.
    expect(bytes.toString('latin1', 12, 16)).toBe('IHDR');
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  });

  // Code review L8: from the shape that BrandMark.tsx draws too, not from a copy of it.
  it.each(ICON_SIZES)('draws the %ipx icon from the mark of BrandMark.tsx', (size) => {
    const svg = iconSvg(size);

    expect(svg).toContain('viewBox="0 0 32 32"');
    expect(svg).toContain(`d="${BRAND_MARK.path}"`);
    for (const { x, y, size: side } of BRAND_MARK.squares) {
      expect(svg).toContain(
        `<rect x="${String(x)}" y="${String(y)}" width="${String(side)}" height="${String(side)}"/>`,
      );
    }
    expect(svg).toContain('fill="#0E0E0E"');
    expect(svg).toContain('#FFFFFF');
    expect(svg).toContain(`width="${String(size)}"`);
    expect(svg).not.toMatch(/d4ff3f/iu);
  });
});
