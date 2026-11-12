// The page's localStorage for the no-flash mirrors of the settings (the theme, theme-mirror.ts;
// the language, locale-mirror.ts). Code review P-L9: one place, and null where there is none (the
// service worker, where the settings store also runs) or where reaching it throws (blocked site
// data: SecurityError), so a caller can test for null and never meets an undefined storage.

/** The part of `localStorage` the mirrors use. */
export interface MirrorStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

export function pageStorage(): MirrorStorage | null {
  try {
    // Undefined in a service worker, whatever the DOM types say.
    const { localStorage } = globalThis as { readonly localStorage?: MirrorStorage };
    return localStorage ?? null;
  } catch {
    return null;
  }
}
