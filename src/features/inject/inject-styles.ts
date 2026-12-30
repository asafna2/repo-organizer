// The quiet variant of the injected UI (T7.27, D53): thin 1px neutral lines, small tags, a small
// square mark on every piece, no heavy frames. Light or dark follows GitHub's color mode
// (github-color-mode.ts) through `data-mode` on each piece's frame, never the extension's theme
// (D51). The frame sets the generic system-ui font, the face GitHub uses on Windows and macOS: a
// page's @font-face can redefine an inherited font name and so redraw our labels, never a generic
// family (security review LOW-1, a small deviation from D53). No font is loaded (no extension
// fonts in the page, so no web_accessible_resources), and the frame pins the other text styles
// a page could pass down through the host: fill color, text security, shadow, indent and writing
// mode. The sheet reaches each closed shadow root through adoptedStyleSheets only (security
// review L8: no <style>, no <link>).
// Layout uses logical properties only (FR-16), so the same rules serve Hebrew and English. The
// highlight (D50) paints two states here, through the same state selectors as states.css: due
// today, and (D59) the active chip of a repository in the library; highlight-scope.test.ts holds
// this file to them. The panel and the Show button of a repository page sit in `ro-page`, the
// width of GitHub's content (1280px at most, 16px at the sides, 32px from a width of 1012px).
// D63 (GitHub.dc.html): an own fork's tags from its original are dashed, and the link to the
// viewer's fork on its original's page is ink, bold and underlined, never the highlight. D65
// (2026-12-30, the maintainer: the panel can hardly be seen): the panel of a repository page
// leaves the quiet variant for a look of its own (PANEL below): a light blue frame, the brand mark
// at 28px, 14px text, 36px buttons with the main action in light blue, and the folders and tags in
// a row of their own; the owner bar, the badges and the Show button keep the quiet variant.
import { HIGHLIGHT, STICKER_COLORS, STICKER_INK } from '@/shared/ui/theme/tokens';
import { PANEL } from './panel-styles';

/** The attribute on a piece's frame that picks the palette. */
export const MODE_ATTRIBUTE = 'data-mode';

const PALETTES = `
.ro-frame[data-mode='light'] {
  --ro-bg: #f6f7f9; --ro-surf: #ffffff; --ro-line: #d0d5db; --ro-ink: #1e2227;
  --ro-muted: #59616b; --ro-dash: #8c949e; --ro-mark: #0e0e0e; --ro-danger-text: #c0261a;
  --ro-focus: #0e0e0e; color-scheme: light;
  --ro-panel-bg: #f1fafe; --ro-panel-line: #8ccff0; --ro-panel-soft: #b5dcef;
  --ro-panel-chip: #ffffff; --ro-panel-muted: #59636e; --ro-accent: #38bdf8;
  --ro-accent-ink: #04202e; --ro-accent-edge: #0284c7; --ro-accent-strong: #0369a1;
  --ro-brand-a: #ff5b38; --ro-brand-b: #0b0e14; --ro-brand-c: #ffc9b8; --ro-brand-d: #ffffff;
}
.ro-frame[data-mode='dark'] {
  --ro-bg: #0f1115; --ro-surf: #161a20; --ro-line: #2d333b; --ro-ink: #e6e8eb;
  --ro-muted: #9ba3ae; --ro-dash: #6b737e; --ro-mark: #f2f2f2; --ro-danger-text: #ff7b6b;
  --ro-focus: #f2f2f2; color-scheme: dark;
  --ro-panel-bg: #101b25; --ro-panel-line: #205e7c; --ro-panel-soft: #2c4a5e;
  --ro-panel-chip: transparent; --ro-panel-muted: #b7bdc6; --ro-accent: #38bdf8;
  --ro-accent-ink: #04202e; --ro-accent-edge: #38bdf8; --ro-accent-strong: #38bdf8;
  --ro-brand-a: #e0f2fe; --ro-brand-b: #0b0e14; --ro-brand-c: #38bdf8; --ro-brand-d: #0ea5e9;
}`;

// UI security review L-2: for important declarations the shadow tree's :host rule wins over the
// page's rules for the host, its important and inline ones too, so the page cannot make the host
// transparent, hidden, filtered, scaled, moved or clipped to clickjack it. Security review LOW-1:
// nor blend it into the page, or move, turn or scale it with the individual transforms, zoom or
// an offset path.
// Security review LOW-6 (the reviewer's option): `all: initial` first, so every other property
// the page could set on the host (its size, overflow, margins, content visibility, and the text
// styles the frame would inherit) starts over; `display` and the pins come after it.
const HOST_PINS = [
  'all: initial',
  'display: block',
  'opacity: 1',
  'visibility: visible',
  'filter: none',
  'transform: none',
  'translate: none',
  'scale: none',
  'rotate: none',
  'zoom: 1',
  'offset-path: none',
  'mix-blend-mode: normal',
  'position: static',
  'clip-path: none',
  'mask: none',
  // Security review LOW-6: an outline with a negative offset paints over the host, a mask box
  // image masks it whatever `mask` says, and a hidden back face hides it once turned.
  'outline: none',
  '-webkit-mask-box-image: none',
  'backface-visibility: visible',
]
  .map((pin) => `${pin} !important;`)
  .join(' ');

const BASE = `
:host { ${HOST_PINS} }
:host::before, :host::after { content: none !important; }
.ro-frame { --ro-hl: ${HIGHLIGHT.fill}; --ro-hl-ink: ${HIGHLIGHT.ink}; }
.ro-frame {
  box-sizing: border-box; color: var(--ro-ink); font-size: 12.5px; line-height: 1.45;
  text-align: start; letter-spacing: normal; font-family: system-ui, sans-serif;
  -webkit-text-fill-color: currentColor; -webkit-text-security: none; text-shadow: none;
  text-indent: 0; writing-mode: horizontal-tb; hyphens: manual; hyphenate-character: auto;
  font-size-adjust: none; -webkit-text-stroke: 0; word-spacing: normal;
}
.ro-frame *, .ro-frame *::before, .ro-frame *::after { box-sizing: border-box; }
.ro-frame svg {
  flex: none; inline-size: 13px; block-size: 13px; fill: none; stroke: currentColor;
}
.ro-frame svg.fill-current { fill: currentColor; }
.ro-frame[dir='ltr'] svg.ro-forward { transform: scaleX(-1); }
.ro-sr {
  position: absolute; inline-size: 1px; block-size: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
}
.ro-mark { flex: none; display: inline-block; inline-size: 9px; block-size: 9px; background: var(--ro-mark); }
.ro-muted { color: var(--ro-muted); }
.ro-error { color: var(--ro-danger-text); }
.ro-strong { font-weight: 700; }
.ro-grow { flex: 1 1 auto; }
.ro-nowrap { white-space: nowrap; }
`;

const PIECES = `
.ro-row, .ro-toolbar, .ro-show {
  border: 1px solid var(--ro-line); border-radius: 2px; background: var(--ro-surf);
}
.ro-row {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-block: 6px 2px;
  padding-block: 3px; padding-inline: 6px 8px;
}
.ro-note {
  flex: 1 1 140px; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ro-toolbar {
  display: flex; flex-wrap: nowrap; align-items: center; gap: 4px 10px; margin-block: 8px;
  padding-inline: 8px 0; block-size: 38px; overflow: hidden;
}
.ro-page { max-inline-size: 1280px; margin-inline: auto; padding-inline: 16px; }
.ro-panel {
  display: flex; flex-direction: column; margin-block: 8px; position: relative;
  border: 1px solid var(--ro-panel-line); border-radius: 8px; background: var(--ro-panel-bg);
  font-size: 14px; --ro-muted: var(--ro-panel-muted);
}
.ro-panel-head {
  display: flex; flex-wrap: nowrap; align-items: center; gap: 12px;
  padding-inline: 14px 8px; block-size: 54px; overflow: hidden;
}
.ro-panel-body {
  display: flex; flex-direction: column; gap: 14px; padding-block: 14px 16px;
  padding-inline: 54px 16px; border-block-start: 1px solid var(--ro-panel-soft);
}
.ro-status:not(:empty) {
  padding-block: 4px; padding-inline: 54px 16px; border-block-start: 1px solid var(--ro-panel-soft);
}
.ro-toolbar .ro-btn, .ro-panel-head .ro-btn, .ro-toolbar .ro-mark { flex: none; }
.ro-actions { display: flex; flex: none; align-items: center; gap: inherit; }
.ro-state {
  flex: 1 1 0; min-inline-size: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ro-state-part + .ro-state-part::before { content: '\\00B7'; padding-inline: 4px; }
.ro-info {
  display: flex; flex: 1 1 0; align-items: center; gap: 8px; min-inline-size: 0; overflow: hidden;
}
.ro-info > .ro-state { flex: 0 1 auto; }
.ro-summary {
  display: flex; flex: 1 1 0; flex-wrap: nowrap; align-items: center; gap: 6px;
  min-inline-size: 0; overflow: hidden;
}
.ro-summary > .ro-more { flex: none; }
.ro-summary-items {
  display: flex; flex: 0 1 auto; flex-wrap: nowrap; align-items: center; gap: 6px;
  min-inline-size: 0; overflow: hidden;
}
.ro-summary-items > * { flex: none; max-inline-size: 16em; overflow: hidden; }
.ro-summary bdi { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ro-panel-body > .ro-summary { flex: none; }
.ro-more { color: var(--ro-muted); font-weight: 700; white-space: nowrap; }
.ro-section { display: flex; flex-direction: column; gap: 4px; }
.ro-section-title {
  display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: 12px;
  font-weight: 700; color: var(--ro-muted);
}
.ro-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
.ro-show { display: inline-flex; margin-block: 8px; }
.ro-tag {
  display: inline-flex; align-items: center; block-size: 18px; padding-inline: 6px;
  border: 1px solid rgba(14, 14, 14, 0.45); border-radius: 2px; color: ${STICKER_INK};
  font-size: 11.5px; font-weight: 500; white-space: nowrap;
}
.ro-tag[data-origin='original'] { border-style: dashed; }
.ro-from-original { margin: 0; }
.ro-name {
  display: inline-block; direction: ltr; max-width: 100%; overflow-wrap: anywhere;
  vertical-align: baseline;
}
.ro-due {
  display: inline-flex; align-items: center; gap: 4px; block-size: 18px; padding-inline: 6px;
  border: 1px solid var(--ro-line); border-radius: 2px; font-size: 11.5px; font-weight: 700;
  white-space: nowrap;
}
.ro-due[data-state='overdue'] { border-color: transparent; background: #d42a18; color: #ffffff; }
.ro-due[data-due='today'] {
  border-color: var(--ro-hl-ink); background: var(--ro-hl); color: var(--ro-hl-ink);
}
.ro-state-part[data-state='active'] {
  display: inline-flex; align-items: center; gap: 6px; block-size: 26px; padding-inline: 9px;
  border: 1px solid var(--ro-hl-ink); border-radius: 5px; background: var(--ro-hl);
  color: var(--ro-hl-ink); font-size: 13px; font-weight: 700; vertical-align: middle;
}
.ro-state-link {
  color: var(--ro-ink); font-weight: 700; text-decoration: underline; text-underline-offset: 3px;
}
.ro-state-link:focus-visible { outline: 2px solid var(--ro-focus); outline-offset: -2px; }
.ro-chip { display: inline-flex; align-items: center; gap: 4px; color: var(--ro-muted); white-space: nowrap; }
`;

const CONTROLS = `
.ro-btn {
  font: inherit; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-block-size: 28px; padding-block: 0; padding-inline: 8px; border: 1px solid var(--ro-line);
  border-radius: 2px; background: var(--ro-surf); color: var(--ro-ink); cursor: pointer;
}
.ro-btn[data-variant='primary'] {
  background: var(--ro-ink); color: var(--ro-surf); border-color: var(--ro-ink); font-weight: 700;
}
.ro-btn[data-variant='dashed'] { border-style: dashed; border-color: var(--ro-dash); }
.ro-btn[data-variant='plain'] { border-color: transparent; background: transparent; }
.ro-btn[data-variant='link'] {
  border-color: transparent; background: transparent; font-weight: 700;
  text-decoration: underline; text-underline-offset: 3px;
}
.ro-btn[data-variant='icon'] {
  inline-size: 36px; min-block-size: 36px; padding-inline: 0; border-color: transparent;
  background: transparent; color: var(--ro-muted);
}
.ro-btn:disabled { cursor: default; opacity: 0.6; }
.ro-btn:focus-visible, .ro-field:focus-visible {
  outline: 2px solid var(--ro-focus); outline-offset: 1px;
}
.ro-toolbar .ro-btn:focus-visible, .ro-panel-head .ro-btn:focus-visible { outline-offset: -3px; }
.ro-btn[data-variant='primary']:focus-visible { outline-color: var(--ro-surf); }
.ro-field {
  font: inherit; inline-size: 100%; padding-block: 4px; padding-inline: 6px;
  border: 1px solid var(--ro-line); border-radius: 2px; background: var(--ro-bg); color: var(--ro-ink);
}
textarea.ro-field { min-block-size: 64px; resize: vertical; }
.ro-form { display: flex; flex-direction: column; gap: 4px; }
.ro-list { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; }
.ro-options { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; }
.ro-link-item {
  display: flex; align-items: center; gap: 8px; padding-block: 3px; padding-inline: 6px;
  border: 1px solid var(--ro-line); border-radius: 2px;
}
.ro-link-item > .ro-btn.ro-grow { min-inline-size: 0; }
.ro-link-text {
  display: flex; flex: 1 1 auto; flex-direction: column; align-items: flex-start;
  min-inline-size: 0;
}
.ro-link-text > * {
  max-inline-size: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ro-sep::before { content: '\\00B7'; padding-inline: 4px; }
.ro-kind {
  display: inline-flex; flex: none; align-items: center; justify-content: center;
  inline-size: 20px; block-size: 20px; border: 1px solid rgba(14, 14, 14, 0.45);
  border-radius: 2px; color: ${STICKER_INK};
}
`;

// D60 (2026-11-13, the user's choice B+D): the note row under the panel's head, and its card. The
// row is one line of a fixed height that starts under the brand (D65: 40px, after the row of
// folders and tags, from 14 + 28 + 12 = 54px: the head's padding, the mark and its gap) and is
// cut, never wrapped: the note's first line shrinks with an ellipsis, and the
// link chips (about 12em each) take at most 55% of a row with a note, so on a narrow row the
// chips shrink first and the note keeps about 40% beside the gap; "+N" stays whole. The focus
// ring of its buttons is drawn inside them, which the row would cut. The card is a manual popover
// in the top layer, fixed under the note (note-card-place.ts): the popover's own inset, margin,
// padding, border, overflow, colors and width give way to the panel's look, and its body lays it
// out, so the popover's own `display: none` while it is not shown stays. Without the Popover API
// the card is absolute in the panel (`.ro-panel` is its containing block).
const NOTE = `
.ro-note-row {
  display: flex; flex-wrap: nowrap; align-items: center; gap: 10px; block-size: 40px;
  padding-block: 0 12px; padding-inline: 54px 16px; overflow: hidden;
}
.ro-note-open, .ro-note-link, .ro-card-link {
  font: inherit; display: inline-flex; align-items: center; padding-block: 0;
  border: 1px solid var(--ro-line); border-radius: 6px; background: transparent;
  color: var(--ro-ink); white-space: nowrap; cursor: pointer;
}
.ro-note-open {
  flex: 0 1 auto; gap: 6px; min-inline-size: 0; block-size: 28px; padding-inline: 6px;
  border-color: transparent; overflow: hidden;
}
.ro-note-open:not([aria-disabled='true']):hover, .ro-note-open[aria-expanded='true'] {
  border-color: var(--ro-line);
}
.ro-note-open[aria-expanded='true'] { background: var(--ro-bg); }
.ro-note-open[aria-disabled='true'] { cursor: default; }
.ro-note-links {
  display: flex; flex: 0 1 auto; flex-wrap: nowrap; align-items: center; gap: 6px;
  min-inline-size: 0; overflow: hidden;
}
.ro-note-open + .ro-note-links { flex: none; max-inline-size: 55%; }
.ro-note-link {
  flex: 0 1 auto; gap: 6px; min-inline-size: 0; max-inline-size: 12em; block-size: 28px;
  padding-inline: 10px; border-color: var(--ro-panel-soft); background: var(--ro-panel-chip);
  overflow: hidden;
}
.ro-note-links > .ro-more { flex: none; }
.ro-note-open svg, .ro-note-link svg { color: var(--ro-muted); }
.ro-note-open bdi, .ro-note-link bdi {
  min-inline-size: 0; overflow: hidden; text-overflow: ellipsis;
}
.ro-note-open bdi[data-cut]::after { content: '\\2026'; }
.ro-note-open:focus-visible, .ro-note-link:focus-visible {
  outline: 2px solid var(--ro-focus); outline-offset: -3px;
}
.ro-note-card {
  position: absolute; z-index: 2; inset: auto; margin: 0;
  inline-size: min(420px, calc(100% - 16px)); padding-block: 10px; padding-inline: 12px;
  border: 1px solid var(--ro-dash); border-radius: 8px; background: var(--ro-surf);
  color: var(--ro-ink); overflow: auto; overscroll-behavior: contain; text-align: start;
}
.ro-note-card[popover] { position: fixed; }
.ro-note-card-body { display: flex; flex-direction: column; gap: 8px; }
.ro-note-text { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.ro-note-text[data-cut]::after { content: '\\2026'; }
.ro-card-line { margin: 0; }
.ro-card-status { margin: 0; }
.ro-card-status:not(:empty) { margin-block-start: 8px; }
.ro-card-sep { block-size: 1px; background: var(--ro-line); }
.ro-card-link {
  display: flex; gap: 8px; inline-size: 100%; min-block-size: 26px; padding-inline: 8px;
  text-align: start;
}
.ro-card-link > bdi { min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; }
.ro-card-link > bdi + bdi { flex: none; max-inline-size: 50%; margin-inline-start: auto; }
.ro-card-link:focus-visible { outline: 2px solid var(--ro-focus); outline-offset: 1px; }
`;

// Code review M2 (round 3): the fixed rows (D56) reflow by the width of their own piece, never by
// what they say. A panel or a bar narrower than 640px (a phone, a narrow window, 200% zoom) takes
// two lines of a fixed 76px: the mark, the brand and the state first, then the actions, whose
// labels shrink with an ellipsis before the Hide button could be cut. D65: the panel's head takes
// its two lines of 96px below 840px, as its one line holds "In your library" and both text
// buttons only from about 722px (more with wider fonts), and below 640px its text buttons drop
// their icons so their labels fit. Below 480px the brand text gives the state its room (the mark stays, and each region keeps its label). Only the panel and
// the bars are containers: a badge or the Show button may sit where its width follows its content.
// The sides of `ro-page` step with the viewport, as GitHub's do (code review L6: a media query).
const NARROW = `
:host([data-repo-organizer='panel']) .ro-frame,
:host([data-repo-organizer='toolbar']) .ro-frame { container-type: inline-size; }
@media (min-width: 1012px) {
  .ro-page { padding-inline: 32px; }
}
@container (max-width: 840px) {
  .ro-panel-head { flex-wrap: wrap; align-content: center; block-size: 96px; }
  .ro-panel-head .ro-actions { flex: 1 1 100%; justify-content: flex-end; min-inline-size: 0; }
}
@container (max-width: 640px) {
  .ro-toolbar { flex-wrap: wrap; align-content: center; block-size: 76px; }
  .ro-panel-head .ro-actions { gap: 8px; }
  .ro-panel-head .ro-btn:not([data-variant='icon']) { padding-inline: 10px; }
  .ro-panel-head .ro-btn:not([data-variant='icon']) svg { display: none; }
  .ro-actions { flex: 1 1 100%; justify-content: flex-end; min-inline-size: 0; }
  .ro-actions .ro-btn:not([data-variant='icon']) { flex: 0 1 auto; min-inline-size: 0; }
  .ro-label { min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
@container (max-width: 480px) {
  .ro-brand { display: none; }
}`;

function toneRules(): string {
  return Object.entries(STICKER_COLORS)
    .map(([tone, color]) => `[data-tone='${tone}'] { background: ${color}; }`)
    .join('\n');
}

/**
 * Security review LOW-4: a page's `@property --ro-ink { inherits: false; initial-value:
 * transparent }` is document-wide, so it reaches the closed roots and erases our colors while the
 * visibility gate still passes. Each load names the custom properties with 48 random bits the
 * page cannot know (it cannot read a closed root's adopted sheet).
 */
export function propertySuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** `css` with every `--ro-` custom property renamed `--ro-<suffix>-`. */
export function withPropertySuffix(css: string, suffix: string): string {
  return css.replaceAll('--ro-', `--ro-${suffix}-`);
}

/** The whole stylesheet of the injected UI, as text for `CSSStyleSheet.replaceSync`. */
export const INJECT_CSS = [PALETTES, BASE, PIECES, CONTROLS, NOTE, PANEL, NARROW, toneRules()].join(
  '\n',
);

/**
 * One constructed sheet, shared by every shadow root of the page; by default the whole stylesheet
 * with the custom property names of this load (LOW-4).
 */
export function createInjectStyleSheet(
  css: string = withPropertySuffix(INJECT_CSS, propertySuffix()),
): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet;
}
