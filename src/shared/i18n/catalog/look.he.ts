// The Hebrew messages of look.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { lookEn } from './look.en';

export const lookHe: CatalogShape<typeof lookEn> = {
  'look.switch.toOriginal': 'חזרה לעיצוב המקורי',
  'look.switch.toNew': 'מעבר לעיצוב החדש',
  'look.switch.keeps': 'התגים וההערות נשארים כמו שהם',
  'look.switched.new': 'העיצוב החדש פועל',
  'look.switched.original': 'העיצוב המקורי פועל',
  'look.settings.label': 'עיצוב',
  'look.settings.body':
    'העיצוב חל על הלוח. התגים, ההערות, התיקיות וכל שאר הנתונים נשארים כמו שהם, ואפשר לעבור בין העיצובים בכל רגע.',
  'look.menu.label': 'תפריט: הגדרות, עיצוב ושפה',
  'look.head.repos': 'ריפוזיטוריז',
  'look.head.tagged': 'עם תגים',
  'look.head.unsorted': 'לא מסווגים',
  'look.head.week': '{change} השבוע',
  'look.head.weeks': 'ריפוזיטוריז שנוספו בכל שבוע, 12 השבועות האחרונים',
  'look.head.share': '{percent}% מהריפוזיטוריז שמוצגים',
  'look.side.search': 'חיפוש בספרייה',
  'look.side.tagsManage': 'ניהול התגים',
  'look.side.tagsMore': 'עוד {count}',
  'look.side.tagsLess': 'פחות תגים',
  'look.side.gist.off': 'סנכרון ה-Gist כבוי',
  'look.bar.language': 'שפה:',
  'look.bar.sort': 'מיון:',
  'look.bar.add': 'שמירת ריפו',
  'look.sheet.topics': 'נושאים ב-GitHub',
  'look.sheet.copy': 'העתקת הכתובת',
  'look.sheet.copied': 'הכתובת הועתקה',
  'look.card.stars': 'כוכבים ב-GitHub: {count}',
  'look.card.note': 'יש הערה',
  'look.dialog.close': 'סגירה',
};
