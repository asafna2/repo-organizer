// D66: the line the head of a tag's view shows after an export or an import of that tag – "Saved
// to your downloads: …", or "Imported …" with Undo. The import runs on the shelf or in the
// settings and then shows the tag, so the line lives here, outside both: one line for one tag at a
// time, read with useSyncExternalStore. A newer line takes its place; opening the rename clears it
// (the rename says its own line then); and it ends by itself after ten minutes, so an Undo never
// waits on a view the person comes back to much later.
import { useSyncExternalStore } from 'react';
import type { ImportRecord, UndoOutcome } from './tag-import-apply';
import type { ExportSaved } from './use-tag-export';

export interface ImportedLine {
  readonly kind: 'imported';
  readonly tagName: string;
  readonly repos: number;
  readonly fresh: number;
  readonly notes: number;
  readonly links: number;
  readonly record: ImportRecord;
  /** Where its undo stands: not asked, running, or done (with what it left). */
  readonly undo: 'none' | 'running' | UndoOutcome;
}

export type HeadLine = { readonly kind: 'exported'; readonly saved: ExportSaved } | ImportedLine;

export interface HeadLineEntry {
  readonly tagId: string;
  readonly seq: number;
  readonly line: HeadLine;
}

/** How long a line stays, in milliseconds. */
export const HEAD_LINE_MS = 10 * 60 * 1000;

let entry: HeadLineEntry | null = null;
let seq = 0;
let listeners: readonly (() => void)[] = [];

function changed(next: HeadLineEntry | null): void {
  entry = next;
  listeners.forEach((listener) => {
    listener();
  });
}

/** Shows `line` in the head of the tag `tagId`; gives its number, for `updateHeadLine`. */
export function setHeadLine(tagId: string, line: HeadLine): number {
  seq += 1;
  const mine = seq;
  changed({ tagId, seq: mine, line });
  setTimeout(() => {
    if (entry?.seq === mine) {
      changed(null);
    }
  }, HEAD_LINE_MS);
  return mine;
}

/** Changes the line number `at`, while it is still the one shown. */
export function updateHeadLine(at: number, line: HeadLine): void {
  if (entry?.seq === at) {
    changed({ ...entry, line });
  }
}

/** Takes away the line of the tag `tagId`. */
export function clearHeadLine(tagId: string): void {
  if (entry?.tagId === tagId) {
    changed(null);
  }
}

function subscribe(listener: () => void): () => void {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((each) => each !== listener);
  };
}

const read = (): HeadLineEntry | null => entry;

/** The line of the tag `tagId`, or null. */
export function useHeadLine(tagId: string): HeadLineEntry | null {
  const current = useSyncExternalStore(subscribe, read, read);
  return current?.tagId === tagId ? current : null;
}
