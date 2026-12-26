// D64: small pure helpers of the poster cards: the star count as GitHub writes it (96K, 1.2M), the
// direction of a text, and the colour of a language's ring, GitHub's colour for the common ones.
// N11 bans purple, so CSS, whose GitHub colour is purple, takes the neutral grey of a language
// without a colour.

const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

export function starCount(count: number): string {
  return COMPACT.format(Math.max(0, count));
}

const LETTER = /\p{L}/u;
const RIGHT_TO_LEFT =
  /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

/**
 * The direction of a text by its first letter, as dir="auto" finds it. The styles line up a text
 * written the other way with the page's start through this attribute (shell.css).
 */
export function textDirection(text: string): 'ltr' | 'rtl' {
  const first = LETTER.exec(text)?.[0];
  return first !== undefined && RIGHT_TO_LEFT.test(first) ? 'rtl' : 'ltr';
}

export const NEUTRAL_LANGUAGE = '#8a93a6';

const LANGUAGE_COLORS: Readonly<Record<string, string>> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572a5',
  Rust: '#dea584',
  Go: '#00add8',
  Shell: '#89e051',
  Swift: '#f05138',
};

export function languageColor(language: string): string {
  return Object.hasOwn(LANGUAGE_COLORS, language)
    ? (LANGUAGE_COLORS[language] ?? NEUTRAL_LANGUAGE)
    : NEUTRAL_LANGUAGE;
}
