// D64: the look of the extension's pages, the new design or the original one, chosen in settings.v1
// (`look`). The new look is the default. It lives in shared/ui, beside the theme, so every surface
// can read it: the dashboard first, then the popup and the github.com pages. Changing it changes
// how the pages are drawn, never any data. The page carries it as data-look on <html>, so the
// new look's styles (all under [data-look='new'] or .rn-*) apply only where it is on.

export const LOOKS = ['new', 'original'] as const;
export type Look = (typeof LOOKS)[number];

export const DEFAULT_LOOK: Look = 'new';

export const LOOK_ATTRIBUTE = 'data-look';

export function isLook(value: unknown): value is Look {
  return typeof value === 'string' && (LOOKS as readonly string[]).includes(value);
}

/** Writes the look to data-look on `root` (the document element by default). */
export function applyLook(look: Look, root: Element = document.documentElement): void {
  root.setAttribute(LOOK_ATTRIBUTE, look);
}
