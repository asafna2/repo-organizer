// D64 (N5): the two families of the new look ship inside the extension as variable woff2 fonts from
// the @fontsource-variable packages, never from a font server: Rubik for Hebrew and Latin, Space
// Grotesk for Latin. new-look-fonts.css has our own @font-face rules, one per subset, with the
// weights and unicode range of the package's own wght.css; the OFL license of each family ships
// in public/licenses as an exact copy of the package's license file.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const css = readFileSync(new URL('./new-look-fonts.css', import.meta.url), 'utf8');

interface ExpectedFace {
  readonly family: string;
  readonly pkg: string;
  readonly subset: string;
}

const EXPECTED: readonly ExpectedFace[] = [
  { family: 'Rubik', pkg: 'rubik', subset: 'hebrew' },
  { family: 'Rubik', pkg: 'rubik', subset: 'latin' },
  { family: 'Space Grotesk', pkg: 'space-grotesk', subset: 'latin' },
];

const LICENSES = [
  { pkg: 'rubik', file: 'Rubik-OFL.txt' },
  { pkg: 'space-grotesk', file: 'SpaceGrotesk-OFL.txt' },
] as const;

function declaration(block: string, property: string): string {
  const match = new RegExp(`${property}:\\s*([^;]+);`).exec(block);
  return (match?.[1] ?? '').replace(/\s+/g, ' ').trim();
}

const FACES = css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('@font-face')
  .slice(1)
  .map((block) => ({
    family: declaration(block, 'font-family'),
    style: declaration(block, 'font-style'),
    weight: declaration(block, 'font-weight'),
    display: declaration(block, 'font-display'),
    src: declaration(block, 'src'),
    range: declaration(block, 'unicode-range').replace(/\s+/g, ''),
  }));

function packageText(pkg: string, file: string): string {
  return readFileSync(require.resolve(`@fontsource-variable/${pkg}/${file}`), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
}

/** The weights and the unicode range the package gives a subset, in its wght.css. */
function packageFace(
  pkg: string,
  file: string,
): { readonly weight: string; readonly range: string } {
  const block = packageText(pkg, 'wght.css')
    .split('@font-face')
    .find((entry) => entry.includes(`/${file})`));
  return {
    weight: declaration(block ?? '', 'font-weight'),
    range: declaration(block ?? '', 'unicode-range').replace(/\s+/g, ''),
  };
}

describe('new-look-fonts.css', () => {
  it('declares exactly the three faces of the new look', () => {
    expect(FACES).toHaveLength(EXPECTED.length);
  });

  it.each(EXPECTED.map((face) => [face.family, face.subset, face] as const))(
    'loads %s (%s) as woff2 from its package, with the package weights and unicode range',
    (family, subset, { pkg }) => {
      const file = `${pkg}-${subset}-wght-normal.woff2`;
      const own = packageFace(pkg, file);
      const face = FACES.find((entry) => entry.src.includes(`/${file}'`));

      expect(own.weight).not.toBe('');
      expect(own.range).not.toBe('');
      expect(face).toEqual({
        family: `'${family}'`,
        style: 'normal',
        weight: own.weight,
        display: 'swap',
        src: `url('@fontsource-variable/${pkg}/files/${file}') format('woff2')`,
        range: own.range,
      });
    },
  );

  it('never points at a font server', () => {
    expect(css).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(css).not.toMatch(/https?:/);
  });
});

describe('the font licenses of the new look', () => {
  it.each(LICENSES.map((license) => [license.file, license] as const))(
    'ships %s unchanged',
    (file, { pkg }) => {
      const shipped = readFileSync(
        new URL(`../../../public/licenses/${file}`, import.meta.url),
        'utf8',
      ).replace(/\r\n/g, '\n');

      expect(shipped).toBe(packageText(pkg, 'LICENSE'));
      expect(shipped).toContain('SIL Open Font License');
    },
  );
});
