// @vitest-environment jsdom
// T7.27 (D53): the quiet variant follows GitHub's color mode through `data-mode`, sets no font
// (GitHub's own font reaches the shadow root by inheritance), and lays out with logical
// properties only (FR-16), so Hebrew and English share it.
import { describe, expect, it } from 'vitest';
import { INJECT_CSS, createInjectStyleSheet } from './inject-styles';

describe('the injected stylesheet', () => {
  it('has a palette for each of GitHub color modes', () => {
    expect(INJECT_CSS).toContain(".ro-frame[data-mode='light']");
    expect(INJECT_CSS).toContain(".ro-frame[data-mode='dark']");
    expect(INJECT_CSS).toContain('color-scheme: dark');
  });

  it('sets no font family: the text keeps GitHub font', () => {
    expect(INJECT_CSS).not.toMatch(/font-family/u);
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
    ]) {
      expect(host).toContain(pinned);
    }
  });

  it('builds a constructed sheet from the text', () => {
    const sheet = createInjectStyleSheet('.ro-mark { inline-size: 9px; }');

    expect(sheet).toBeInstanceOf(CSSStyleSheet);
    expect(sheet.cssRules).toHaveLength(1);
  });
});
