// Try-out 2026-11-08 (T10.05's icons brought forward): draws the extension icons into
// public/icon/<size>.png, where WXT finds them and lists them in the manifest (`icons`; the toolbar
// falls back to them). The drawing is the brand mark of src/shared/ui/BrandMark.tsx (D50) in the
// light theme's inversion: white marks on an ink square, never the highlight. The toolbar sizes
// fill the square; 48 and 128 keep Chrome's transparent margin of an eighth on each side.
// Run `node scripts/render-icons.ts` (Node 24 strips the types). It uses the Chromium that
// Playwright already cached (never `playwright install`) and adds no dependency. Code review L8: the
// drawing comes from the shape BrandMark.tsx draws too (src/shared/ui/brand-mark-shape.ts).
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BRAND_MARK } from '../src/shared/ui/brand-mark-shape.ts';

export const ICON_SIZES = [16, 32, 48, 128] as const;

const INK = '#0E0E0E';
const WHITE = '#FFFFFF';

/** The transparent margin on each side: none at the toolbar sizes. */
function marginOf(size: number): number {
  return size >= 48 ? size / 8 : 0;
}

const px = (value: number) => String(value);

/** The mark in its own box: the ink square, the path and the four squares (brand-mark-shape.ts). */
function markSvg(): string {
  const { box, path, pathOpacity, pathWidth, squares } = BRAND_MARK;
  const rects = squares.map(
    ({ x, y, size }) =>
      `<rect x="${px(x)}" y="${px(y)}" width="${px(size)}" height="${px(size)}"/>`,
  );
  return [
    `<rect width="${px(box)}" height="${px(box)}" fill="${INK}"/>`,
    `<path d="${path}" fill="none" stroke="${WHITE}" stroke-opacity="${px(pathOpacity)}" `,
    `stroke-width="${px(pathWidth)}" stroke-linecap="square" stroke-linejoin="miter"/>`,
    `<g fill="${WHITE}">`,
    ...rects,
    '</g>',
  ].join('');
}

/** The icon at `size` pixels as an SVG document. */
export function iconSvg(size: number): string {
  const margin = marginOf(size);
  const inner = size - 2 * margin;
  const box = px(BRAND_MARK.box);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px(size)}" height="${px(size)}" `,
    `viewBox="0 0 ${px(size)} ${px(size)}">`,
    `<svg x="${px(margin)}" y="${px(margin)}" width="${px(inner)}" height="${px(inner)}" `,
    `viewBox="0 0 ${box} ${box}">`,
    markSvg(),
    '</svg></svg>',
  ].join('');
}

/** Draws every size into public/icon with the cached Chromium. */
async function render(): Promise<void> {
  const { chromium } = await import('@playwright/test');
  const out = fileURLToPath(new URL('../public/icon/', import.meta.url));
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const size of ICON_SIZES) {
      const page = await browser.newPage({
        viewport: { width: size, height: size },
        deviceScaleFactor: 1,
      });
      await page.setContent(
        `<!doctype html><html><body style="margin:0">${iconSvg(size)}</body></html>`,
      );
      await page
        .locator('body > svg')
        .screenshot({ path: `${out}${String(size)}.png`, omitBackground: true });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  process.stdout.write(`render-icons wrote ${ICON_SIZES.join(', ')} px to ${out}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await render();
}
