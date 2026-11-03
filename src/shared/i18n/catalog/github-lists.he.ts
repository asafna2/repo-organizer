// The Hebrew messages of github-lists.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { githubListsEn } from './github-lists.en';

export const githubListsHe: CatalogShape<typeof githubListsEn> = {
  'errors.lists.noAccess':
    'הטוקן הזה לא יכול לקרוא את הרשימות שלך ב-GitHub, ולכן שום רשימה לא יובאה. ייבוא רשימות דורש טוקן classic עם scope user.',
  'lists.import.action': 'ייבוא הרשימות מ-GitHub',
  'lists.import.working': 'מייבא את הרשימות מ-GitHub…',
  'lists.import.hint':
    'קורא את הרשימות שלך ב-GitHub פעם אחת ויוצר תיקייה ברמה העליונה לכל אחת. שום דבר לא נכתב ל-GitHub.',
  'lists.import.done':
    'יובאו {lists} רשימות: {created} תיקיות חדשות, {reused} תיקיות קיימות שוב בשימוש, {added} ריפוזיטוריז תויקו.',
  'filters.notInList': 'לא באף רשימה ב-GitHub',
  'lists.import.none': 'לא נמצאו רשימות ב-GitHub לטוקן הזה. שום דבר לא השתנה.',
};
