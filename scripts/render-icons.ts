// Try-out 2026-11-08 (T10.05's icons brought forward): draws the extension icons into
// public/icon/<size>.png, where WXT finds them and lists them in the manifest (`icons`; the toolbar
// falls back to them). The drawing is the brand mark of src/shared/ui/BrandMark.tsx (D50) in the
// light theme's inversion: white marks on an ink square, never the highlight. The toolbar sizes
// fill the square; 48 and 128 keep Chrome's transparent margin of an eighth on each side.
// Run `node scripts/render-icons.ts` (Node 24 strips the types). It uses the Chromium that
// Playwright already cached (never `playwright install`) and adds no dependency.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ICON_SIZES = [16, 32, 48, 128] as const;

const INK = '#0E0E0E';
const WHITE = '#FFFFFF';

/** The transparent margin on each side: none at the toolbar sizes. */
function marginOf(size: number): number {
  return size >= 48 ? size / 8 : 0;
}

/** The icon at `size` pixels as an SVG document. */
export function iconSvg(size: number): string {
  const margin = marginOf(size);
  const inner = size - 2 * margin;
  const px = (value: number) => String(value);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px(size)}" height="${px(size)}" `,
    `viewBox="0 0 ${px(size)} ${px(size)}">`,
    `<svg x="${px(margin)}" y="${px(margin)}" width="${px(inner)}" height="${px(inner)}" `,
    'viewBox="0 0 32 32">',
    `<rect width="32" height="32" fill="${INK}"/>`,
    '<path d="M8.5 21.5 13.5 10.5 21.5 13.5 23.5 22" fill="none" ',
    `stroke="${WHITE}" stroke-opacity="0.7" stroke-width="1.4" stroke-linecap="square" `,
    'stroke-linejoin="miter"/>',
    `<g fill="${WHITE}">`,
    '<rect x="6.5" y="19.5" width="4" height="4"/>',
    '<rect x="11" y="8" width="5" height="5"/>',
    '<rect x="20" y="12" width="3" height="3"/>',
    '<rect x="21.5" y="20" width="4" height="4"/>',
    '</g></svg></svg>',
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
