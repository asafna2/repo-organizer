// T1.18, D54: the bundled fonts. fonts.css declares exactly the faces in use, as woff2 from the
// @fontsource packages with their unicode ranges, and the OFL license of each family ships in
// public/licenses as an exact copy of the package's license file.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const css = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8');

interface Family {
  readonly name: string;
  readonly pkg: string;
  readonly license: string;
  readonly subsets: readonly string[];
  readonly weights: readonly number[];
}

const FAMILIES: readonly Family[] = [
  {
    name: 'Heebo',
    pkg: 'heebo',
    license: 'Heebo-OFL.txt',
    subsets: ['hebrew', 'latin'],
    weights: [400, 500, 700, 800],
  },
  {
    name: 'Secular One',
    pkg: 'secular-one',
    license: 'SecularOne-OFL.txt',
    subsets: ['hebrew', 'latin'],
    weights: [400],
  },
  {
    name: 'Space Mono',
    pkg: 'space-mono',
    license: 'SpaceMono-OFL.txt',
    subsets: ['latin'],
    weights: [400, 700],
  },
];

interface Face {
  readonly family: string;
  readonly style: string;
  readonly weight: string;
  readonly display: string;
  readonly src: string;
  readonly range: string;
}

function declaration(block: string, property: string): string {
  const match = new RegExp(`${property}:\\s*([^;]+);`).exec(block);
  return (match?.[1] ?? '').replace(/\s+/g, ' ').trim();
}

const FACES: readonly Face[] = css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('@font-face')
  .slice(1)
  .map((block) => ({
    family: declaration(block, 'font-family'),
    style: declaration(block, 'font-style'),
    weight: declaration(block, 'font-weight'),
    display: declaration(block, 'font-display'),
    src: declaration(block, 'src'),
    range: declaration(block, 'unicode-range'),
  }));

const EXPECTED = FAMILIES.flatMap((family) =>
  family.weights.flatMap((weight) => family.subsets.map((subset) => ({ family, weight, subset }))),
);

function packageText(pkg: string, file: string): string {
  return readFileSync(require.resolve(`@fontsource/${pkg}/${file}`), 'utf8').replace(/\r\n/g, '\n');
}

function unicodeRange(pkg: string, subset: string): string {
  const ranges = JSON.parse(packageText(pkg, 'unicode.json')) as Readonly<Record<string, string>>;
  return (ranges[subset] ?? '').replace(/\s+/g, '');
}

describe('fonts.css', () => {
  it('declares exactly the twelve faces in use', () => {
    expect(FACES).toHaveLength(EXPECTED.length);
    expect(EXPECTED).toHaveLength(12);
  });

  it.each(EXPECTED.map((face) => [face.family.name, face.weight, face.subset, face] as const))(
    'loads %s %s (%s) as woff2 from its package, with the package unicode range',
    (_name, weight, subset, { family }) => {
      const file = `${family.pkg}-${subset}-${String(weight)}-normal.woff2`;
      const face = FACES.find((entry) => entry.src.includes(`/${file}'`));

      expect(face && { ...face, range: face.range.replace(/\s+/g, '') }).toEqual({
        family: `'${family.name}'`,
        style: 'normal',
        weight: String(weight),
        display: 'swap',
        src: `url('@fontsource/${family.pkg}/files/${file}') format('woff2')`,
        range: unicodeRange(family.pkg, subset),
      });
    },
  );

  it('never points at a font server', () => {
    expect(css).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(css).not.toMatch(/https?:/);
  });
});

describe('font licenses', () => {
  it.each(FAMILIES.map((family) => [family.name, family] as const))(
    'ships the OFL license of %s unchanged',
    (_name, family) => {
      const shipped = readFileSync(
        new URL(`../../../public/licenses/${family.license}`, import.meta.url),
        'utf8',
      ).replace(/\r\n/g, '\n');

      expect(shipped).toBe(packageText(family.pkg, 'LICENSE'));
      expect(shipped).toContain('SIL Open Font License');
    },
  );
});
