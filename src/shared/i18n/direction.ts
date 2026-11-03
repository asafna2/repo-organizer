import type { Locale } from './locale';

export type Direction = 'ltr' | 'rtl';

const DIRECTIONS: Readonly<Record<Locale, Direction>> = {
  he: 'rtl',
  en: 'ltr',
};

/** The writing direction for `dir` attributes; layouts use logical CSS properties only. */
export function direction(locale: Locale): Direction {
  return DIRECTIONS[locale];
}
