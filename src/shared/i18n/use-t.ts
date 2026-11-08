import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react';
import { direction, type Direction } from './direction';
import type { Locale } from './locale';
import { createTranslator, type Translate } from './translate';

export interface I18n {
  readonly locale: Locale;
  readonly dir: Direction;
  readonly t: Translate;
}

const I18nContext = createContext<I18n | null>(null);

export interface I18nProviderProps {
  readonly locale: Locale;
  readonly children?: ReactNode;
}

/** Provides the translator for `locale`; switching the prop switches the language at runtime. */
export function I18nProvider({ locale, children }: I18nProviderProps): ReactElement {
  const value = useMemo<I18n>(
    () => ({ locale, dir: direction(locale), t: createTranslator(locale) }),
    [locale],
  );
  return createElement(I18nContext, { value }, children);
}

export function useT(): I18n {
  const value = useContext(I18nContext);
  if (value === null) {
    throw new Error('useT() must be called inside an <I18nProvider>.');
  }
  return value;
}
