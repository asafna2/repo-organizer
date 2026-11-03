// T3.09: the note of one repository, saved automatically 800 ms after the last change.
import type { ReactElement } from 'react';
import type { NoteStore } from './note-store';

export const NOTE_AUTOSAVE_MS = 800;

export interface NoteEditorProps {
  readonly repoId: number;
  /** The stored note when the editor opens. */
  readonly initial: string;
  readonly store: Pick<NoteStore, 'save'>;
  readonly delayMs?: number;
}

export function NoteEditor(props: NoteEditorProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
