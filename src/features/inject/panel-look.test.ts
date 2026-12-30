// D65 (2026-12-30, the maintainer after a try-out: the panel is so small that it can hardly be
// seen; the design in the canvas): the panel of a repository page stands out from GitHub's page.
// It has a frame of its own in light blue, the extension's brand mark at 28px (bright in GitHub's
// dark mode, in its own colors in the light), text of 14px and buttons of 36px, with its main
// action in light blue; the folders and tags have a row of their own under the head. Each row
// keeps a fixed height, as since D56: the head 54px (96px below 840px), the row of folders and
// tags and the note row 40px each. The owner bar and the badges keep the quiet look (D53).
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@/shared/ui/theme/contrast';
import { INJECT_CSS } from './inject-styles';

type Mode = 'light' | 'dark';
const MODES: readonly Mode[] = ['light', 'dark'];

/** The declarations of every rule of exactly `selector` (outside and inside at-rules). */
function declarationsOf(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return [...INJECT_CSS.matchAll(new RegExp(`(?:^|[\\n}])\\s*${escaped} \\{([^}]*)\\}`, 'gu'))]
    .map((match) => match[1] ?? '')
    .join(' ');
}

/** The custom properties of a color mode's palette, by name. */
function paletteOf(mode: Mode): ReadonlyMap<string, string> {
  const block = declarationsOf(`.ro-frame[data-mode='${mode}']`);
  return new Map(
    [...block.matchAll(/(--ro-[\w-]+):\s*([^;]+);/gu)].map((match) => [
      match[1] ?? '',
      (match[2] ?? '').trim(),
    ]),
  );
}

function colorOf(mode: Mode, name: string): string {
  const value = paletteOf(mode).get(name);
  if (value === undefined) {
    throw new Error(`The ${mode} palette has no ${name}.`);
  }
  return value;
}

/** The rules of the narrow head, below 640px. */
function narrowRules(): string {
  return /@container \(max-width: 640px\) \{([\s\S]*?)\n\}/u.exec(INJECT_CSS)?.[1] ?? '';
}

/** The rules of the head on two lines, below 840px. */
function twoLineRules(): string {
  return /@container \(max-width: 840px\) \{([\s\S]*?)\n\}/u.exec(INJECT_CSS)?.[1] ?? '';
}

/** The first length of `property` in the rule of `selector`, in pixels. */
function pixelsOf(selector: string, property: string): number {
  const found = new RegExp(`(?:^|[;\\s])${property}: (\\d+)px`, 'u').exec(declarationsOf(selector));
  if (found === null) {
    throw new Error(`${selector} has no ${property} in pixels.`);
  }
  return Number(found[1]);
}

describe('the frame of the panel (D65)', () => {
  it('has a light blue frame of its own, rounded, with text of 14px', () => {
    const panel = declarationsOf('.ro-panel');

    for (const declaration of [
      'border: 1px solid var(--ro-panel-line)',
      'border-radius: 8px',
      'background: var(--ro-panel-bg)',
      'font-size: 14px',
      '--ro-muted: var(--ro-panel-muted)',
    ]) {
      expect(panel).toContain(declaration);
    }
    // The owner bar, the badges and the Show button keep the quiet look of D53.
    const quiet = declarationsOf('.ro-row, .ro-toolbar, .ro-show');
    expect(quiet).toContain('border: 1px solid var(--ro-line)');
    expect(quiet).toContain('border-radius: 2px');
  });

  it.each(MODES)('keeps the text of the %s panel readable on its background', (mode) => {
    const background = colorOf(mode, '--ro-panel-bg');

    for (const text of ['--ro-ink', '--ro-panel-muted', '--ro-danger-text']) {
      expect(contrastRatio(colorOf(mode, text), background), text).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(colorOf(mode, '--ro-focus'), background)).toBeGreaterThanOrEqual(3);
  });

  it.each(MODES)('paints the main action of the %s panel light blue, with dark text', (mode) => {
    const accent = colorOf(mode, '--ro-accent');

    expect(accent).toBe('#38bdf8');
    expect(contrastRatio(colorOf(mode, '--ro-accent-ink'), accent)).toBeGreaterThanOrEqual(4.5);
    // The edge of the main button stands out from the panel (WCAG 1.4.11).
    const background = colorOf(mode, '--ro-panel-bg');
    expect(contrastRatio(colorOf(mode, '--ro-accent-edge'), background)).toBeGreaterThanOrEqual(3);
    // The focus of a field: on the field and on the panel around it.
    for (const around of [background, colorOf(mode, '--ro-bg')]) {
      expect(contrastRatio(colorOf(mode, '--ro-accent-strong'), around)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('the brand mark of the panel (D65)', () => {
  it('is bright in the dark mode, and in its own colors in the light', () => {
    expect(colorOf('dark', '--ro-brand-a')).toBe('#e0f2fe');
    expect(colorOf('dark', '--ro-brand-c')).toBe('#38bdf8');
    expect(colorOf('dark', '--ro-brand-d')).toBe('#0ea5e9');
    expect(colorOf('light', '--ro-brand-a')).toBe('#ff5b38');
    expect(colorOf('light', '--ro-brand-c')).toBe('#ffc9b8');
    expect(colorOf('light', '--ro-brand-d')).toBe('#ffffff');
    // The maintainer: in the dark mode the mark must stand out.
    expect(
      contrastRatio(colorOf('dark', '--ro-brand-a'), colorOf('dark', '--ro-panel-bg')),
    ).toBeGreaterThanOrEqual(7);
  });

  it('draws the mark at 28px, rounded, with each shape in its color and no stroke', () => {
    const mark = declarationsOf('.ro-brand-mark');
    for (const declaration of [
      'inline-size: 28px',
      'block-size: 28px',
      'border-radius: 7px',
      'overflow: hidden',
    ]) {
      expect(mark).toContain(declaration);
    }
    const art = declarationsOf('.ro-frame svg.ro-brand-art');
    expect(art).toContain('inline-size: 28px');
    expect(art).toContain('stroke: none');
    for (const shape of ['a', 'b', 'c', 'd']) {
      expect(declarationsOf(`.ro-brand-art .ro-brand-${shape}`)).toContain(
        `fill: var(--ro-brand-${shape})`,
      );
    }
  });
});

describe('the head of the panel (D65)', () => {
  // The review of D65: one line holds the state, the brand and both text buttons from about
  // 722px (in English, whose labels are the longest; wider with wider fonts), so between 640 and
  // that width "In your library" was cut. The head takes its two lines below 840px, by its own
  // width alone, and the owner bar keeps its own two lines below 640px.
  it('keeps one line of a fixed 54px, and two of 96px below 840px', () => {
    const head = declarationsOf('.ro-panel-head');

    for (const declaration of [
      'flex-wrap: nowrap',
      'block-size: 54px',
      'overflow: hidden',
      'padding-inline: 14px 8px',
      'gap: 12px',
    ]) {
      expect(head).toContain(declaration);
    }
    expect(declarationsOf('.ro-panel-head .ro-brand')).toContain('font-size: 15px');
    const twoLines = twoLineRules();
    expect(twoLines).toMatch(/\.ro-panel-head \{[^}]*flex-wrap: wrap;[^}]*block-size: 96px/u);
    expect(twoLines).toMatch(
      /\.ro-panel-head \.ro-actions \{[^}]*flex: 1 1 100%;[^}]*justify-content: flex-end/u,
    );
    expect(twoLines).not.toContain('.ro-toolbar');
    expect(narrowRules()).toMatch(/\.ro-toolbar \{[^}]*block-size: 76px/u);
  });

  // At 400px the labels of the 36px buttons were cut ("Edit in dashb…"): below 640px the head's
  // text buttons lose their icons and some room, which their labels say without.
  it('keeps the labels of the head whole below 640px by dropping the icons beside them', () => {
    const narrow = narrowRules();

    expect(narrow).toMatch(/\.ro-panel-head \.ro-actions \{[^}]*gap: 8px/u);
    expect(narrow).toMatch(
      /\.ro-panel-head \.ro-btn:not\(\[data-variant='icon'\]\) \{[^}]*padding-inline: 10px/u,
    );
    expect(narrow).toContain(
      ".ro-panel-head .ro-btn:not([data-variant='icon']) svg { display: none; }",
    );
  });

  it('has buttons of 36px, the main one light blue and the others framed', () => {
    const buttons = declarationsOf('.ro-panel-head .ro-btn');
    expect(buttons).toContain('min-block-size: 36px');
    expect(buttons).toContain('border-radius: 6px');
    const main = declarationsOf(".ro-panel .ro-btn[data-variant='primary']");
    for (const declaration of [
      'border-color: var(--ro-accent-edge)',
      'background: var(--ro-accent)',
      'color: var(--ro-accent-ink)',
    ]) {
      expect(main).toContain(declaration);
    }
    const other = declarationsOf(".ro-panel .ro-btn[data-variant='secondary']");
    expect(other).toContain('border-color: var(--ro-panel-soft)');
    expect(other).toContain('font-weight: 600');
  });

  // The ring is drawn inside the main button wherever it is, in the head and in the details (the
  // review of D65: outside it, the dark text color vanished on the dark panel, 1.04:1). On the
  // light blue it takes that dark text color, as the surface color would vanish there.
  it('draws the focus ring of the main button inside it, in its dark text color', () => {
    const ring = declarationsOf(".ro-panel .ro-btn[data-variant='primary']:focus-visible");

    expect(ring).toContain('outline-color: var(--ro-accent-ink)');
    expect(ring).toContain('outline-offset: -3px');
  });

  // The design: "Hide details" points up, at what it closes.
  it('turns the arrow of the details toggle up while they are open', () => {
    expect(declarationsOf(".ro-panel-head .ro-btn[aria-expanded='true'] .ro-icon")).toContain(
      'transform: rotate(180deg)',
    );
  });

  it('gives the state the whole line, now that the folders and tags have a row', () => {
    expect(INJECT_CSS).not.toContain('.ro-info:has(');
  });
});

describe('the rows under the head (D65)', () => {
  it('gives the folders and tags a row of a fixed 40px that is cut, never wrapped', () => {
    const row = declarationsOf('.ro-summary-row');

    for (const declaration of [
      'flex-wrap: nowrap',
      'block-size: 40px',
      'padding-block: 0 12px',
      'padding-inline: 54px 16px',
      'overflow: hidden',
    ]) {
      expect(row).toContain(declaration);
    }
    expect(narrowRules()).not.toContain('ro-summary-row');
  });

  it('draws the folders and tags of the panel at 28px, and the quiet tags elsewhere as before', () => {
    const tag = declarationsOf('.ro-panel .ro-tag');
    expect(tag).toContain('block-size: 28px');
    expect(tag).toContain('font-size: 13.5px');
    expect(tag).toContain('border-radius: 6px');
    const folder = declarationsOf('.ro-panel .ro-folder');
    expect(folder).toContain('block-size: 28px');
    expect(folder).toContain('border: 1px solid var(--ro-panel-soft)');
    expect(declarationsOf('.ro-tag')).toContain('block-size: 18px');
  });

  it('starts the rows and the details under the brand name, past the mark and its gap', () => {
    const brandStart =
      pixelsOf('.ro-panel-head', 'padding-inline') +
      pixelsOf('.ro-brand-mark', 'inline-size') +
      pixelsOf('.ro-panel-head', 'gap');

    expect(brandStart).toBe(54);
    for (const piece of ['.ro-summary-row', '.ro-note-row', '.ro-panel-body']) {
      expect(declarationsOf(piece), piece).toContain(`padding-inline: ${brandStart}px 16px`);
    }
    expect(declarationsOf('.ro-note-row')).toContain('block-size: 40px');
    expect(declarationsOf('.ro-note-link')).toContain('block-size: 28px');
    expect(declarationsOf('.ro-panel-body')).toContain(
      'border-block-start: 1px solid var(--ro-panel-soft)',
    );
  });

  it('frames the fields of the details, and rings a focused one in the strong light blue', () => {
    expect(declarationsOf('.ro-panel .ro-field')).toContain('border-radius: 6px');
    expect(declarationsOf('.ro-panel .ro-field:focus-visible')).toContain(
      'outline: 2px solid var(--ro-accent-strong)',
    );
  });
});
