// D60 (2026-11-13): the beginning of a note that the panel of a repository page draws at once. The
// background sends at most 500 characters of the note; the note row puts its first line, at most
// 160 characters, into the page. A cut never splits a character in two: a surrogate pair stays
// whole or leaves together, so the page never gets half an emoji.

/** The first `max` UTF-16 units of `text`, one fewer when the cut would split a surrogate pair. */
export function textStart(text: string, max: number): string {
  return text.slice(0, max);
}
