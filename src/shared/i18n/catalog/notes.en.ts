// Notes (Phase 3): the errors of the store and the note editor.
import type { MessageCatalog } from '../types';

export const notesEn = {
  'errors.notes.tooLong': 'A note can have up to {max} characters.',
  'card.note': 'Note:',
  'details.note': 'Note',
  'note.placeholder': 'Why did you save this repo? What should you check?',
  'note.saved': 'Saved automatically',
  // Try-out 2026-11-08: a hint before any typing, then a confirmation after each save.
  'note.hint': 'Saves by itself as you type',
  'note.savedAt': 'Saved at {time}',
  'note.saving': 'Saving…',
  'note.announce.saved': 'Note saved.',
  'errors.notes.read': 'The note could not be read in this browser. Reload the page to try again.',
  // Phase 7 security review M3: the dashboard keeps the note as it was before edits on github.com.
  'errors.notes.noPreviousVersion': 'There is no earlier version of this note to bring back.',
} as const satisfies MessageCatalog;
