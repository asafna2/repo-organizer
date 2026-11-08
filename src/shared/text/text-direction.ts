// Try-out 2026-11-08, round 2 (#14): the direction of a note. `dir="auto"` follows the first strong
// letter, so a Hebrew note that starts with a Latin name ("proveskit ב-GitHub הוא ארגון…") was laid
// out left to right as a whole. A text is right to left when its Hebrew and Arabic letters are at
// least as many as its Latin ones, and left to right when they are fewer. Addresses do not count
// (a Hebrew line with a long URL stays Hebrew), and a text with no letter left (empty, digits,
// addresses) takes the direction of the interface.
import type { Direction } from '@/shared/i18n/direction';

const ADDRESS = /\b(?:https?:\/\/|www\.)\S+/giu;
const RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]/gu;
const LATIN_LETTER = /\p{Script=Latin}/gu;

function count(text: string, letters: RegExp): number {
  return text.match(letters)?.length ?? 0;
}

/** The direction to lay `text` out in; `fallback` (the interface's) when it has no letter. */
export function textDirection(text: string, fallback: Direction): Direction {
  const words = text.replace(ADDRESS, ' ');
  const rtl = count(words, RTL_LETTER);
  const latin = count(words, LATIN_LETTER);
  if (rtl === 0 && latin === 0) {
    return fallback;
  }
  return rtl >= latin ? 'rtl' : 'ltr';
}
