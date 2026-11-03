// The quiet variant of the injected UI (T7.27, D53). Specified in inject-styles.test.ts.

/** The attribute on a piece's frame that picks the palette. */
export const MODE_ATTRIBUTE = 'data-mode';

/** The whole stylesheet of the injected UI, as text for `CSSStyleSheet.replaceSync`. */
export const INJECT_CSS = '';

/** One constructed sheet, shared by every shadow root of the page. */
export function createInjectStyleSheet(css: string = INJECT_CSS): CSSStyleSheet {
  return new CSSStyleSheet({ media: css });
}
