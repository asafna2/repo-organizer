// The Hebrew messages of notes.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { notesEn } from './notes.en';

export const notesHe: CatalogShape<typeof notesEn> = {
  'errors.notes.tooLong': 'הערה יכולה להכיל עד {max} תווים.',
  'card.note': 'הערה:',
  'details.note': 'הערה',
  'note.placeholder': 'למה שמרת את הריפו הזה? מה לבדוק בו?',
  'note.saved': 'נשמר אוטומטית',
  'note.hint': 'נשמר לבד תוך כדי הקלדה',
  'note.savedAt': 'נשמר ב-{time}',
  'note.saving': 'שומר…',
  'note.announce.saved': 'ההערה נשמרה.',
  'errors.notes.read': 'לא ניתן היה לקרוא את ההערה בדפדפן הזה. כדאי לטעון את הדף מחדש.',
  'errors.notes.noPreviousVersion': 'אין גרסה קודמת של ההערה הזו להחזיר.',
};
