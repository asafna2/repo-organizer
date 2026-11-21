// The Hebrew messages of corpus.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { corpusEn } from './corpus.en';

export const corpusHe: CatalogShape<typeof corpusEn> = {
  'errors.sync.storage':
    'לא הצלחנו לשמור את הריפוזיטוריז בדפדפן הזה. הסנכרון ינסה שוב מאוחר יותר, ושום דבר לא אבד.',
  'errors.sync.noToken': 'קודם צריך לחבר טוקן של GitHub, ואז לסנכרן.',
  'sync.label': 'מצב הסנכרון',
  'sync.never': 'עוד לא סונכרן',
  'sync.starting': 'הסנכרון מתחיל…',
  'sync.running.starred': {
    one: 'מסנכרן כוכבים: ריפו אחד עד עכשיו',
    two: 'מסנכרן כוכבים: שני ריפוזיטוריז עד עכשיו',
    other: 'מסנכרן כוכבים: {count} ריפוזיטוריז עד עכשיו',
  },
  'sync.running.owned': {
    one: 'קוראים את הריפוזיטוריז שלך. נקרא עד עכשיו: ריפו אחד',
    two: 'קוראים את הריפוזיטוריז שלך. נקראו עד עכשיו: שני ריפוזיטוריז',
    other: 'קוראים את הריפוזיטוריז שלך. נקראו עד עכשיו: {count}',
  },
  'sync.done': 'סונכרן {when}',
  'sync.retry': 'ינסה שוב {when}',
  'sync.now': 'סנכרון עכשיו',
  'sync.cancel': 'עצירת הסנכרון',
  'budget.free': 'תקציב ה-API: {percent}% פנוי',
  'errors.sync.slowDown': 'GitHub ביקש להאט כמה פעמים ברצף. הסנכרון ימתין לריצה המתוזמנת הבאה.',
  'sync.announce.running': 'מסנכרן את הריפוזיטוריז…',
  'sync.announce.ended': 'הסנכרון הסתיים.',
};
