// D65 (2026-12-30, the maintainer after a try-out: the panel can hardly be seen; the design in the
// canvas): the panel of a repository page stands out. The brand mark of the extension at 28px, in
// the palette's colors (bright in GitHub's dark mode, its own in the light); the brand name at
// 15px; 36px buttons, the main action light blue with dark text (its focus ring inside it in that
// dark text, which the light blue would hide), the others framed; the tags and folders at 28px.
// The fields of the details are framed, and a focused one rings in the strong light blue. The
// folders and tags have a row of their own under the head, of a fixed 40px that is cut, never
// wrapped, starting under the brand name (14 + 28 + 12 = 54px), as the note row and the details do.
// A part of INJECT_CSS (inject-styles.ts), which renames its custom properties for each load; it
// colors with the palette's custom properties only.
export const PANEL = `
.ro-brand-mark {
  flex: none; display: inline-flex; inline-size: 28px; block-size: 28px; border-radius: 7px;
  overflow: hidden;
}
.ro-frame svg.ro-brand-art { inline-size: 28px; block-size: 28px; stroke: none; }
.ro-brand-art .ro-brand-a { fill: var(--ro-brand-a); }
.ro-brand-art .ro-brand-b { fill: var(--ro-brand-b); }
.ro-brand-art .ro-brand-c { fill: var(--ro-brand-c); }
.ro-brand-art .ro-brand-d { fill: var(--ro-brand-d); }
.ro-panel-head .ro-brand { font-size: 15px; }
.ro-panel-head .ro-btn { min-block-size: 36px; gap: 8px; padding-inline: 14px; border-radius: 6px; }
.ro-panel-head .ro-btn[data-variant='icon'] { padding-inline: 0; }
.ro-frame .ro-panel-head .ro-btn svg { inline-size: 16px; block-size: 16px; }
.ro-panel-head .ro-btn[aria-expanded='true'] .ro-icon { transform: rotate(180deg); }
.ro-panel .ro-btn { border-radius: 6px; }
.ro-panel .ro-btn[data-variant='primary'] {
  border-color: var(--ro-accent-edge); background: var(--ro-accent); color: var(--ro-accent-ink);
}
.ro-panel-head .ro-btn[data-variant='primary'] { padding-inline: 16px; }
.ro-panel .ro-btn[data-variant='primary']:focus-visible {
  outline-color: var(--ro-accent-ink); outline-offset: -3px;
}
.ro-panel .ro-btn[data-variant='secondary'] {
  border-color: var(--ro-panel-soft); background: var(--ro-panel-chip); font-weight: 600;
}
.ro-panel .ro-section-title { font-size: 13px; }
.ro-panel .ro-field {
  padding-block: 6px; padding-inline: 10px; border-color: var(--ro-panel-soft); border-radius: 6px;
}
.ro-panel .ro-field:focus-visible {
  outline: 2px solid var(--ro-accent-strong); outline-offset: -1px;
}
.ro-summary-row {
  display: flex; flex-wrap: nowrap; align-items: center; block-size: 40px;
  padding-block: 0 12px; padding-inline: 54px 16px; overflow: hidden;
}
.ro-summary-row .ro-summary, .ro-summary-row .ro-summary-items { gap: 8px; }
.ro-panel .ro-tag {
  block-size: 28px; padding-inline: 10px; border-radius: 6px; font-size: 13.5px; font-weight: 600;
}
.ro-panel .ro-folder {
  block-size: 28px; gap: 6px; padding-inline: 10px; border: 1px solid var(--ro-panel-soft);
  border-radius: 6px; background: var(--ro-panel-chip); color: var(--ro-ink);
}
.ro-frame .ro-panel .ro-folder svg { inline-size: 15px; block-size: 15px; }
`;
