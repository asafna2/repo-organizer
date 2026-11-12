import { en, type MessageKey, type Messages } from './en';
import { he } from './he';
import type { Locale } from './locale';
import type { PluralForms } from './types';

export type TranslateParams = Readonly<Record<string, string | number>>;

/** Looks up a message, picks its plural form from `params.count` and fills `{name}` slots. */
export type Translate = (key: MessageKey, params?: TranslateParams) => string;

export const catalogs: Readonly<Record<Locale, Messages>> = { en, he };

const PLACEHOLDER = /\{(\w+)\}/g;

// U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE: a string parameter in the
// other direction (an English repo name in a Hebrew message) cannot reorder the text around it.
const ISOLATE_START = '⁨';
const ISOLATE_END = '⁩';

/** `text` isolated from the text around it, as every string parameter of a message is. */
export function isolate(text: string): string {
  return `${ISOLATE_START}${text}${ISOLATE_END}`;
}

function selectForm(forms: PluralForms, rules: Intl.PluralRules, count: unknown): string {
  return typeof count === 'number' ? (forms[rules.select(count)] ?? forms.other) : forms.other;
}

function interpolate(
  template: string,
  params: TranslateParams | undefined,
  numbers: Intl.NumberFormat,
): string {
  if (params === undefined) {
    return template;
  }
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    // Own parameters only: {toString} must not reach Object.prototype.
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    if (value === undefined) {
      return placeholder;
    }
    return typeof value === 'number' ? numbers.format(value) : isolate(value);
  });
}

export function createTranslator(locale: Locale, catalog: Messages = catalogs[locale]): Translate {
  const rules = new Intl.PluralRules(locale);
  const numbers = new Intl.NumberFormat(locale);

  return (key, params) => {
    const message = catalog[key];
    const template =
      typeof message === 'string' ? message : selectForm(message, rules, params?.count);
    return interpolate(template, params, numbers);
  };
}
