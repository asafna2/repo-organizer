// D8, FR-16: the interface language is chosen in the extension, not taken from the browser.
// English is the default since 2026-12-28 (the maintainer's request, for the open-source release);
// Hebrew is one toggle away. An install from before keeps Hebrew (settings/install-locale.ts).

export const LOCALES = ['he', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** The locale the language toggle switches to. */
export function nextLocale(locale: Locale): Locale {
  const index = LOCALES.indexOf(locale);
  return LOCALES[(index + 1) % LOCALES.length] ?? DEFAULT_LOCALE;
}
