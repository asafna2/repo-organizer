// The Hebrew messages of fork-tags.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { forkTagsEn } from './fork-tags.en';

export const forkTagsHe: CatalogShape<typeof forkTagsEn> = {
  'settings.forks.title': 'Forks',
  'settings.forks.intro': 'ה-forks שיצרתם מריפוזיטוריז של אחרים.',
  'settings.forks.tags': 'התגים של המקור מופיעים גם על ה-forks שלי',
  'settings.forks.tagsHint':
    'תג שמוסיפים למקור מופיע גם על ה-fork, במסגרת מקווקווה, וה-fork נמצא בחיפוש ובסינון לפי התג. כשהאפשרות כבויה, כל fork מראה רק את התגים שלו.',
  'card.ownFork': 'ה-fork שלך',
  'card.hasFork': 'יש לך fork',
  'tags.fromOriginal': 'מהמקור',
  'tags.fromOriginal.prefix': 'מהמקור:',
  'tags.fromOriginal.title': 'מהמקור: {parent}',
  'tags.fromOriginal.list': 'תגים מהמקור',
  'tags.fromOriginal.body': 'התגים האלה מגיעים מ-{parent}, ומשתנים יחד איתו.',
  'tags.fromOriginal.edit': 'עריכה במקור',
  'tags.onForks': 'התגים האלה מופיעים גם על ה-fork שלך.',
  'tags.picker.labelFork': 'הוספת תג ל-fork',
  'fork.openOriginal': 'פתיחת המקור',
  'fork.yourFork': 'ה-fork שלך',
  'fork.openFork': 'פתיחת ה-fork',
};
