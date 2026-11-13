// D60 (2026-11-13): the beginning of a note that the panel of a repository page draws at once. The
// background sends at most 500 characters of the note; the note row puts its first line, at most
// 160 characters, into the page. A cut never splits a character in two: code review L14, what the
// eye takes for one (a grapheme: a family emoji joined by ZWJ, a letter with its accent) stays
// whole or leaves whole, within the limit in UTF-16 units, which the answer's schema counts. Only
// a single grapheme longer than the limit is cut inside, and then never inside a surrogate pair.

const HIGH_SURROGATE_FIRST = 0xd800;
const HIGH_SURROGATE_LAST = 0xdbff;
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function isHighSurrogate(code: number): boolean {
  return code >= HIGH_SURROGATE_FIRST && code <= HIGH_SURROGATE_LAST;
}

/** Where the last whole grapheme of `text` within `max` UTF-16 units ends; 0 if none fits. */
function graphemeEnd(text: string, max: number): number {
  let end = 0;
  for (const { index, segment } of GRAPHEMES.segment(text)) {
    if (index + segment.length > max) {
      break;
    }
    end = index + segment.length;
  }
  return end;
}

/** The first `max` UTF-16 units of `text` at most, cut after its last whole grapheme. */
export function textStart(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  const end = graphemeEnd(text, max);
  if (end > 0) {
    return text.slice(0, end);
  }
  const cut = text.slice(0, max);
  return isHighSurrogate(cut.charCodeAt(cut.length - 1)) ? cut.slice(0, -1) : cut;
}

const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/u;

/** The first line of `text` that has more than white space, trimmed; '' when there is none. */
export function firstLine(text: string): string {
  return (
    text
      .split(LINE_BREAK)
      .map((line) => line.trim())
      .find((line) => line !== '') ?? ''
  );
}
