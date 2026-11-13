// D60 (2026-11-13): the beginning of a note that the panel of a repository page draws at once. The
// background sends at most 500 characters of the note; the note row puts its first line, at most
// 160 characters, into the page. A cut never splits a character in two: a surrogate pair stays
// whole or leaves together, so the page never gets half an emoji.

const HIGH_SURROGATE_FIRST = 0xd800;
const HIGH_SURROGATE_LAST = 0xdbff;

function isHighSurrogate(code: number): boolean {
  return code >= HIGH_SURROGATE_FIRST && code <= HIGH_SURROGATE_LAST;
}

/** The first `max` UTF-16 units of `text`, one fewer when the cut would split a surrogate pair. */
export function textStart(text: string, max: number): string {
  if (text.length <= max) {
    return text;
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
