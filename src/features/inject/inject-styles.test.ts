// @vitest-environment jsdom
// T7.27 (D53): the quiet variant follows GitHub's color mode through `data-mode`, loads no font
// (the system font, which is GitHub's on Windows and macOS), and lays out with logical
// properties only (FR-16), so Hebrew and English share it.
import { describe, expect, it } from 'vitest';
import {
  INJECT_CSS,
  createInjectStyleSheet,
  propertySuffix,
  withPropertySuffix,
} from './inject-styles';

describe('the injected stylesheet', () => {
  it('has a palette for each of GitHub color modes', () => {
    expect(INJECT_CSS).toContain(".ro-frame[data-mode='light']");
    expect(INJECT_CSS).toContain(".ro-frame[data-mode='dark']");
    expect(INJECT_CSS).toContain('color-scheme: dark');
  });

  // Security review LOW-1: the frame inherits from the page's host, so a page could restyle the
  // text of our buttons into another label: a @font-face that redefines GitHub's font name, a
  // fill color, bullets for every letter, a shadow, an indent off screen or vertical writing. A
  // generic family cannot be redefined by @font-face; on Windows and macOS system-ui is the face
  // GitHub uses (D53, a small deviation). No font is loaded.
  it('sets only the system font, and pins the text styles a page could pass down', () => {
    const frame = [...INJECT_CSS.matchAll(/\.ro-frame \{([^}]*)\}/gu)]
      .map((rule) => rule[1] ?? '')
      .join(' ');
    for (const pinned of [
      'font-family: system-ui, sans-serif',
      '-webkit-text-fill-color: currentColor',
      '-webkit-text-security: none',
      'text-shadow: none',
      'text-indent: 0',
      'writing-mode: horizontal-tb',
    ]) {
      expect(frame).toContain(pinned);
    }
    expect(INJECT_CSS.match(/font-family/gu)).toHaveLength(1);
    expect(INJECT_CSS).not.toMatch(/@font-face|@import|url\(/u);
  });

  it('uses no physical side (left, right, margin-left, text-align: left)', () => {
    expect(INJECT_CSS).not.toMatch(/(?<![\w-])(?:left|right)\s*:/u);
    expect(INJECT_CSS).not.toMatch(/(?:margin|padding|border)-(?:left|right)/u);
    expect(INJECT_CSS).not.toMatch(/text-align:\s*(?:left|right)/u);
  });

  it('gives every sticker tone of the tags its fill', () => {
    expect(INJECT_CSS).toContain("[data-tone='rose'] { background: #FFB3C1; }");
    expect(INJECT_CSS).toContain("[data-tone='sky'] { background: #AFCBFF; }");
  });

  // UI security review L-2: an important :host rule of the shadow tree wins over the page's rules
  // for the host, even its important and inline ones, so the page cannot hide or move the host.
  it('pins what the page could use to hide or move a host', () => {
    const host = /:host \{([^}]*)\}/u.exec(INJECT_CSS)?.[1] ?? '';
    for (const pinned of [
      'opacity: 1 !important',
      'visibility: visible !important',
      'filter: none !important',
      'transform: none !important',
      'position: static !important',
      'clip-path: none !important',
      'mask: none !important',
      // Security review LOW-1: what else draws the host differently, moved or scaled.
      'mix-blend-mode: normal !important',
      'translate: none !important',
      'scale: none !important',
      'rotate: none !important',
      'zoom: 1 !important',
      'offset-path: none !important',
      // Security review LOW-6: an outline over the host, a mask box image, a flipped back face.
      'outline: none !important',
      '-webkit-mask-box-image: none !important',
      'backface-visibility: visible !important',
    ]) {
      expect(host).toContain(pinned);
    }
    // Security review LOW-6 (the reviewer's option): every other property the page could set on
    // the host, its size and inherited text styles among them, starts over; the pins come after.
    expect(host.trim().startsWith('all: initial !important; display: block !important;')).toBe(
      true,
    );
  });

  // Security review LOW-6: a page rule can paint the host's pseudo-elements over our buttons.
  it('takes the host its pseudo-elements, and pins the other text styles of the frame', () => {
    expect(INJECT_CSS).toContain(':host::before, :host::after { content: none !important; }');
    const frame = [...INJECT_CSS.matchAll(/\.ro-frame \{([^}]*)\}/gu)]
      .map((rule) => rule[1] ?? '')
      .join(' ');
    for (const pinned of [
      'hyphens: manual',
      'hyphenate-character: auto',
      'font-size-adjust: none',
      '-webkit-text-stroke: 0',
      'word-spacing: normal',
    ]) {
      expect(frame).toContain(pinned);
    }
  });

  // Security review LOW-4: a page's `@property --ro-ink { inherits: false; initial-value:
  // transparent }` reaches the closed root and erases our colors. The sheet of each load names its
  // custom properties with a suffix the page cannot know.
  it('names the custom properties of each load with a suffix the page cannot know', () => {
    const css = withPropertySuffix(INJECT_CSS, 'a1b2c3d4e5f6');

    expect(css).not.toMatch(/--ro-(?!a1b2c3d4e5f6-)/u);
    expect(css).toContain('color: var(--ro-a1b2c3d4e5f6-ink)');
    expect(propertySuffix()).toMatch(/^[a-f\d]{12}$/u);
    expect(propertySuffix()).not.toBe(propertySuffix());
  });

  it('builds a constructed sheet from the text', () => {
    const sheet = createInjectStyleSheet('.ro-mark { inline-size: 9px; }');

    expect(sheet).toBeInstanceOf(CSSStyleSheet);
    expect(sheet.cssRules).toHaveLength(1);
  });

  // Round 3, D56: the closed panel and the bars now say whether the library holds the page's
  // repository or how much of its owner, so their box must not depend on it: one line of a
  // fixed height, and a state text that is cut, not wrapped.
  it('keeps the closed panel head and the bars on one line of a fixed height', () => {
    const rule = (selector: string) =>
      [...INJECT_CSS.matchAll(new RegExp(`${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'gu'))]
        .map((match) => match[1] ?? '')
        .join(' ');
    for (const selector of ['.ro-panel-head', '.ro-toolbar']) {
      expect(rule(selector)).toContain('flex-wrap: nowrap');
      expect(rule(selector)).toMatch(/block-size: \d+px/u);
      expect(rule(selector)).toContain('overflow: hidden');
    }
    for (const declaration of [
      'white-space: nowrap',
      'overflow: hidden',
      'text-overflow: ellipsis',
    ]) {
      expect(rule('.ro-state')).toContain(declaration);
    }
  });

  // Code review M2 (round 3): the fixed rows cut the focus ring of their buttons, and lost their
  // reflow at narrow widths and at 200% zoom. The ring is drawn inside the button; a narrow piece
  // (a container query, so its own width alone decides) gets two lines of a fixed 76px: the state
  // on the first, the actions on the second, whose labels shrink before the Hide button would.
  it('draws the focus ring inside the rows, and gives narrow rows two lines of a fixed height', () => {
    expect(INJECT_CSS).toMatch(
      /\.ro-toolbar \.ro-btn:focus-visible,\s*\.ro-panel-head \.ro-btn:focus-visible \{[^}]*outline-offset: -3px/u,
    );
    expect(INJECT_CSS).toMatch(
      /:host\(\[data-repo-organizer='panel'\]\) \.ro-frame,\s*:host\(\[data-repo-organizer='toolbar'\]\) \.ro-frame \{[^}]*container-type: inline-size/u,
    );
    const narrow = /@container \(max-width: 640px\) \{([\s\S]*?)\n\}/u.exec(INJECT_CSS)?.[1] ?? '';
    expect(narrow).toContain('flex-wrap: wrap');
    expect(narrow).toContain('block-size: 76px');
    expect(narrow).toMatch(/\.ro-actions \{[^}]*flex: 1 1 100%/u);
    expect(narrow).toMatch(/\.ro-label \{[^}]*text-overflow: ellipsis/u);
  });
});

/** The declarations of every rule of exactly `selector` (outside and inside at-rules). */
function declarationsOf(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return [...INJECT_CSS.matchAll(new RegExp(`(?:^|[\\n}])\\s*${escaped} \\{([^}]*)\\}`, 'gu'))]
    .map((match) => match[1] ?? '')
    .join(' ');
}

// Try-out 2026-11-12: the closed panel drew an empty band under its head (a 74px host for a 38px
// head): the panel's gap and bottom padding around an empty status line. The closed panel is its
// head alone; the details and a status that says something bring their own room. The panel and
// the Show button of a repository page line up with GitHub's content: 1280px at most, centered,
// 16px at the sides and 32px from a width of 1012px, like GitHub's container.
describe('the panel of a repository page (D59)', () => {
  it('gives the closed panel its head alone, with no band under it', () => {
    const panel = declarationsOf('.ro-panel');

    expect(panel).toContain('flex-direction: column');
    expect(panel).not.toMatch(/gap|padding/u);
    expect(declarationsOf('.ro-panel-head')).not.toContain('border-block-end');
    expect(declarationsOf('.ro-panel-body')).toMatch(/padding: 10px;[^}]*gap: 8px/u);
    expect(declarationsOf('.ro-panel-body')).toContain('border-block-start: 1px solid');
    expect(declarationsOf('.ro-status:not(:empty)')).toContain('padding-block: 4px');
  });

  it('lines the panel and the Show button up with the width of GitHub content', () => {
    const page = declarationsOf('.ro-page');

    expect(page).toContain('max-inline-size: 1280px');
    expect(page).toContain('margin-inline: auto');
    expect(page).toContain('padding-inline: 16px');
    // Code review L6: GitHub steps its sides with the viewport (a media query), so the panel does
    // too, and the Show button's frame stays no container (it may sit in a narrow inline block).
    expect(INJECT_CSS).toMatch(
      /@media \(min-width: 1012px\) \{\s*\.ro-page \{ padding-inline: 32px; \}\s*\}/u,
    );
    expect(INJECT_CSS).not.toContain('@container (min-width: 1012px)');
    expect(INJECT_CSS).not.toContain(":host([data-repo-organizer='show'])");
  });

  it('draws the state of a repository in the library as the active chip, ink on the highlight', () => {
    const chip = declarationsOf(".ro-state-part[data-state='active']");

    expect(chip).toContain('background: var(--ro-hl)');
    expect(chip).toContain('color: var(--ro-hl-ink)');
    expect(chip).toContain('block-size: 20px');
  });

  it('has a primary button, and keeps the summary of the head on one cut line', () => {
    expect(declarationsOf(".ro-btn[data-variant='primary']")).toMatch(
      /background: var\(--ro-ink\);[^}]*color: var\(--ro-surf\)/u,
    );
    const summary = declarationsOf('.ro-summary');
    expect(summary).toContain('flex-wrap: nowrap');
    expect(summary).toContain('overflow: hidden');
    expect(summary).toContain('min-inline-size: 0');
  });

  // Code review H1: the focus ring of the head's buttons is drawn inside them, in the focus color;
  // on the primary button's ink it would vanish (about 1.2:1), so there it takes the surface color.
  it('draws the focus ring of the primary button in the surface color', () => {
    const focus = declarationsOf(".ro-btn[data-variant='primary']:focus-visible");

    expect(focus).toContain('outline-color: var(--ro-surf)');
    expect(focus).not.toContain('var(--ro-ink)');
  });

  // Code review M4 and L5: the names may be cut at the end of their own row, never "+N"; a
  // summary shown in the details (the switch off) keeps its height there. D60: the note flag left
  // the head for the note row.
  it('cuts only the names of the summary, and keeps it whole in the details', () => {
    const names = declarationsOf('.ro-summary-items');

    expect(names).toContain('flex: 0 1 auto');
    expect(names).toContain('min-inline-size: 0');
    expect(names).toContain('overflow: hidden');
    expect(declarationsOf('.ro-summary > .ro-more')).toContain('flex: none');
    expect(INJECT_CSS).not.toContain('ro-note-flag');
    expect(declarationsOf('.ro-panel-body > .ro-summary')).toContain('flex: none');
  });

  // M4, found by the E2E check at 400px: a long fork status beside a summary takes at most half
  // of the line, so it is the one cut (with an ellipsis), never "+N".
  it('gives the state at most half of a line it shares with a summary', () => {
    expect(declarationsOf('.ro-info:has(> .ro-summary) > .ro-state')).toContain(
      'max-inline-size: 50%',
    );
  });

  // The README shot of the open details (2026-12-28): each link is a button, and a button centers
  // its text, so the title and the site of every link stood in the middle of the row. The column
  // places each line at the start of the panel, so an English title in Hebrew starts at the same
  // edge as its site line (text-align: start would follow each line's own direction). The E2E
  // check is in ltr-rtl.spec.ts.
  it('puts the title and the site of each link at the start of the panel, cut at its width', () => {
    const column = declarationsOf('.ro-link-text');
    expect(column).toContain('align-items: flex-start');
    expect(column).not.toContain('text-align');
    expect(declarationsOf('.ro-link-text > *')).toContain('max-inline-size: 100%');
    // The button that opens the link may be narrower than its title, or the title would never
    // be cut and the row would run past the panel (panel-link-title.spec.ts).
    expect(declarationsOf('.ro-link-item > .ro-btn.ro-grow')).toContain('min-inline-size: 0');
  });
});

/** The text of every rule whose selector names a piece of the note row or the note card. */
function noteRules(): string {
  return [...INJECT_CSS.matchAll(/([^{}]*\.ro-(?:note|card)-[^{}]*)\{([^}]*)\}/gu)]
    .map((match) => `${match[1] ?? ''}{${match[2] ?? ''}}`)
    .join('\n');
}

// D60 (2026-11-13, the user's choice B+D): under the head, a second row of a fixed 30px that
// starts under the brand and never wraps: the note's first line (cut with an ellipsis) and up to
// three link chips of about 12em. The links take at most 55% of a row with a note, so the note
// keeps about 40% beside the gap when the row is narrow, and the chips shrink first (at 400px:
// 329px of row, 181 for the chips, 10 of gap, 138 for the note). The card is a popover in the
// top layer, fixed to the viewport, with the popover's own look taken away; where the browser has
// no popover it is absolute in the panel. Only the extension's tokens color them.
describe('the note row and the note card (D60)', () => {
  it('keeps the note row on one line of a fixed 30px, under the brand', () => {
    const row = declarationsOf('.ro-note-row');

    expect(row).toContain('block-size: 30px');
    expect(row).toContain('flex-wrap: nowrap');
    expect(row).toContain('overflow: hidden');
    expect(row).toContain('padding-inline: 27px 10px');
    const narrow = /@container \(max-width: 640px\) \{([\s\S]*?)\n\}/u.exec(INJECT_CSS)?.[1] ?? '';
    expect(narrow).not.toContain('ro-note-row');
  });

  it('cuts the note with an ellipsis, and gives the note about 40% before the chips shrink', () => {
    const note = declarationsOf('.ro-note-open');
    expect(note).toContain('flex: 0 1 auto');
    expect(note).toContain('min-inline-size: 0');
    expect(declarationsOf('.ro-note-open bdi, .ro-note-link bdi')).toContain(
      'text-overflow: ellipsis',
    );
    const chip = declarationsOf('.ro-note-link');
    expect(chip).toContain('max-inline-size: 12em');
    expect(chip).toContain('min-inline-size: 0');
    expect(declarationsOf('.ro-note-open + .ro-note-links')).toContain('max-inline-size: 55%');
    expect(declarationsOf('.ro-note-links > .ro-more')).toContain('flex: none');
  });

  it('draws the card in the top layer with the look of a popover taken away', () => {
    const card = declarationsOf('.ro-note-card');
    for (const declaration of [
      'position: absolute',
      'inset: auto',
      'margin: 0',
      'padding-block: 10px',
      'padding-inline: 12px',
      'border: 1px solid var(--ro-dash)',
      'overflow: auto',
      'background: var(--ro-surf)',
      'color: var(--ro-ink)',
    ]) {
      expect(card).toContain(declaration);
    }
    expect(declarationsOf('.ro-note-card[popover]')).toContain('position: fixed');
    expect(declarationsOf('.ro-panel')).toContain('position: relative');
    const text = declarationsOf('.ro-note-text');
    expect(text).toContain('white-space: pre-line');
    expect(text).toContain('overflow-wrap: anywhere');
    expect(INJECT_CSS).toContain(".ro-note-text[data-cut]::after { content: '\\2026'; }");
  });

  it('shows the focus of the note, the chips and the card links, and colors with tokens only', () => {
    expect(declarationsOf('.ro-note-open:focus-visible, .ro-note-link:focus-visible')).toMatch(
      /outline: 2px solid var\(--ro-focus\);\s*outline-offset: -3px/u,
    );
    expect(declarationsOf('.ro-card-link:focus-visible')).toContain(
      'outline: 2px solid var(--ro-focus)',
    );
    const rules = noteRules();
    expect(rules).toContain('.ro-note-row');
    expect(rules).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(/iu);
  });

  // Code review L6, L7, M1: a first line cut at 160 ends with an ellipsis; the note opens nothing
  // while the details are open and does not look as if it would; the card's status line takes
  // room only when it says something.
  it('marks a cut first line, a note that opens nothing, and a card that says why', () => {
    expect(INJECT_CSS).toContain(".ro-note-open bdi[data-cut]::after { content: '\\2026'; }");
    expect(declarationsOf(".ro-note-open[aria-disabled='true']")).toContain('cursor: default');
    expect(INJECT_CSS).toContain(".ro-note-open:not([aria-disabled='true']):hover");
    expect(INJECT_CSS).not.toMatch(/\.ro-note-open:hover/u);
    expect(declarationsOf('.ro-card-status:not(:empty)')).toContain('margin-block-start: 8px');
  });

  // Code review L8: a wheel at the end of a card that scrolls scrolls no page, which closes it.
  it('keeps the scroll of the card in the card', () => {
    expect(declarationsOf('.ro-note-card')).toContain('overscroll-behavior: contain');
  });
});

describe('a repository name inside a sentence (D63)', () => {
  // The coordinator's look at the Hebrew shot (2026-12-25): a repository name inside a sentence
  // is one box that never splits across the sentence's lines, and wraps inside itself only when
  // it is longer than a whole line.
  it('keeps a repository name whole inside a sentence', () => {
    const name = declarationsOf('.ro-name');
    for (const declaration of [
      'display: inline-block',
      'direction: ltr',
      'max-width: 100%',
      'overflow-wrap: anywhere',
      'vertical-align: baseline',
    ]) {
      expect(name).toContain(declaration);
    }
  });
});
