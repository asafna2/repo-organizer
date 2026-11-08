import { useLayoutEffect } from 'react';
import { direction } from './direction';
import type { Locale } from './locale';

/**
 * Keeps `lang` and `dir` of an element in step with the interface language. Extension pages use
 * the document root; injected UI passes its own host element instead (D53).
 */
export function useDocumentLocale(
  locale: Locale,
  target: Element = document.documentElement,
): void {
  useLayoutEffect(() => {
    target.setAttribute('lang', locale);
    target.setAttribute('dir', direction(locale));
  }, [locale, target]);
}
