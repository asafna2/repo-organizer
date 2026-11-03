// Notes (Phase 3): the errors of the store and the note editor.
import type { MessageCatalog } from '../types';

export const notesEn = {
  'errors.notes.tooLong': 'A note can have up to {max} characters.',
  'card.note': 'Note:',
  'details.note': 'Note',
  'note.placeholder': 'Why did you save this repo? What should you check?',
  'note.saved': 'Saved automatically',
  'note.saving': 'Saving…',
  'note.announce.saved': 'Note saved.',
  'errors.notes.read': 'The note could not be read in this browser. Reload the page to try again.',
} as const satisfies MessageCatalog;
