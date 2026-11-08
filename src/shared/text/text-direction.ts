// Try-out 2026-11-08, round 2 (#14): the direction of a note. `dir="auto"` follows the first strong
// letter, so a Hebrew note that starts with a Latin name ("proveskit ב-GitHub הוא ארגון…") was laid
// out left to right as a whole. A text is right to left when its Hebrew and Arabic letters are at
// least as many as its other letters, and left to right when they are fewer (code review L1: every
// other script, Cyrillic, Greek and CJK among them, is left to right). Addresses and code tokens do
// not count (a Hebrew line about `src/index.ts`, `package.json` or a long URL stays Hebrew): a
// token is code when `/`, `.`, `@` or `_` stands inside it, between two other characters, so a
// word before a full stop still counts. A text with no letter left (empty, digits, addresses)
// takes the direction of the interface. Code review M1 (round 3): it runs on every keystroke, so
// the text is split on white space and each token is tested on its own, in linear time (one
// regex with a leading `\S*` took 229 ms for a token of 20,000 letters).
import type { Direction } from '@/shared/i18n/direction';

const ADDRESS = /\b(?:https?:\/\/|www\.)\S+/giu;
const WHITE_SPACE = /\s+/u;
/** A `/`, `.`, `@` or `_` between two other characters makes a token code. Never global. */
const INNER_MARK = /[^/.@_][/.@_]+[^/.@_]/u;
const RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]/gu;
const LETTER = /\p{L}/gu;

function count(text: string, letters: RegExp): number {
  return text.match(letters)?.length ?? 0;
}

/** The words of `text`, without its addresses and code tokens. */
function wordsOf(text: string): string {
  return text
    .replace(ADDRESS, ' ')
    .split(WHITE_SPACE)
    .filter((token) => !INNER_MARK.test(token))
    .join(' ');
}

/** The direction to lay `text` out in; `fallback` (the interface's) when it has no letter. */
export function textDirection(text: string, fallback: Direction): Direction {
  const words = wordsOf(text);
  const letters = count(words, LETTER);
  if (letters === 0) {
    return fallback;
  }
  const rtl = count(words, RTL_LETTER);
  return rtl >= letters - rtl ? 'rtl' : 'ltr';
}
