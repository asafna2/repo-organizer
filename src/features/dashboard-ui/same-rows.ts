// Perf (E2E grid scroll, 2026-12-25): whether two reads of a table found the same rows, in the same
// order. IndexedDB gives new objects on every read, so the rows are compared by their content; a
// read again that finds nothing new can then keep the objects already on screen.

/** Whether `a` and `b` hold rows of the same content in the same order. */
export function sameRows(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((row, i) => JSON.stringify(row) === JSON.stringify(b[i]));
}
