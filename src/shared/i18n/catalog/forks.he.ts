// The Hebrew messages of forks.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { forksEn } from './forks.en';

export const forksHe: CatalogShape<typeof forksEn> = {
  'fork.identical': 'מעודכן',
  'fork.behind': {
    one: 'מאחור בקומיט אחד',
    two: 'מאחור בשני קומיטים',
    other: 'מאחור ב-{count} קומיטים',
  },
  'fork.ahead': {
    one: 'לפני בקומיט אחד',
    two: 'לפני בשני קומיטים',
    other: 'לפני ב-{count} קומיטים',
  },
  'fork.diverged': 'התפצל: {ahead}, {behind}',
  'fork.divergedAhead': { one: '1 לפני', two: '2 לפני', other: '{count} לפני' },
  'fork.divergedBehind': { one: '1 מאחור', two: '2 מאחור', other: '{count} מאחור' },
  'fork.of': 'fork של {parent}',
  'fork.checked': 'נבדק {time}',
  'fork.never': 'עוד לא נבדק',
  'fork.uncompared': 'GitHub לא הצליח להשוות אותו ל-upstream שלו',
  'fork.checkNow': 'בדיקה עכשיו',
  'fork.checkAll': 'בדיקת כל ה-forks עכשיו',
  'fork.checking': 'בודקים…',
  'fork.checkFailed': {
    one: 'fork אחד לא נבדק; הבדיקה הבאה תנסה אותו שוב.',
    two: 'שני forks לא נבדקו; הבדיקה הבאה תנסה אותם שוב.',
    other: '{count} forks לא נבדקו; הבדיקה הבאה תנסה אותם שוב.',
  },
  'fork.checkStopped': 'הבדיקה נעצרה מוקדם; הבדיקה הבאה תמשיך משם.',
  'fork.title': 'Upstream',
  'filters.forkBehind': 'forks שמאחור ב-upstream',
};
