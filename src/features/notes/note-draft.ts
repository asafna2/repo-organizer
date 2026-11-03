// Review H1: how the note editor's draft follows the stored note. The editor reads its note live
// (use-note-draft.ts); each delivery is a snapshot of the body and its stamp. While the field
// holds what is stored (clean), a snapshot with another stamp is a change made elsewhere (another
// tab, an import, an undo, which may put back an older stamp) and replaces the field. While the
// user's text is not saved yet (dirty), the draft stays: the last write wins. A snapshot read
// while a save is in flight may predate that save, so then only a newer stamp counts. A snapshot
// with the typed body makes the editor clean whatever its stamp (the echo of a save).
import type { Note } from '@/shared/db/types';

export interface NoteSnapshot {
  readonly body: string;
  /** The `updatedAt` of the live note; null when there is none. */
  readonly stamp: string | null;
}

export interface DraftState {
  /** The text in the field. */
  readonly typed: string;
  /** The body this editor last knew to be stored, and its stamp. */
  readonly stored: string;
  readonly stamp: string | null;
  /** Saves still in flight. */
  readonly saving: number;
}

export function snapshotOf(note: Note | null): NoteSnapshot {
  return note === null ? { body: '', stamp: null } : { body: note.body, stamp: note.updatedAt };
}

/** The first draft: the stored note, or the text an editor that just closed is still saving. */
export function firstDraft(snapshot: NoteSnapshot, unsaved: string | null): DraftState {
  return {
    typed: unsaved ?? snapshot.body,
    stored: snapshot.body,
    stamp: snapshot.stamp,
    saving: 0,
  };
}

/** The draft after a snapshot arrives; `readWhileSaving` is true when a save was in flight. */
export function receiveSnapshot(
  draft: DraftState,
  snapshot: NoteSnapshot,
  readWhileSaving: boolean,
): DraftState {
  if (snapshot.body === draft.typed) {
    return { ...draft, stored: snapshot.body, stamp: snapshot.stamp };
  }
  if (draft.typed !== draft.stored) {
    return draft;
  }
  const mine = draft.stamp ?? '';
  const theirs = snapshot.stamp ?? '';
  const changed = readWhileSaving || draft.saving > 0 ? theirs > mine : theirs !== mine;
  return changed
    ? { ...draft, typed: snapshot.body, stored: snapshot.body, stamp: snapshot.stamp }
    : draft;
}

// The text each closed editor is still saving, by repository: an editor opened again before that
// save lands starts from it instead of the older stored note.
let unsavedByRepo: ReadonlyMap<number, string> = new Map();

export function unsavedNote(repoId: number): string | null {
  return unsavedByRepo.get(repoId) ?? null;
}

export function rememberUnsaved(repoId: number, body: string): void {
  unsavedByRepo = new Map([...unsavedByRepo, [repoId, body]]);
}

/** Forgets the text once it is saved, unless a later flush replaced it. */
export function forgetUnsaved(repoId: number, body: string): void {
  if (unsavedByRepo.get(repoId) === body) {
    unsavedByRepo = new Map([...unsavedByRepo].filter(([id]) => id !== repoId));
  }
}
