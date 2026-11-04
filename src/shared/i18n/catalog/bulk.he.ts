// The Hebrew messages of bulk.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { bulkEn } from './bulk.en';

export const bulkHe: CatalogShape<typeof bulkEn> = {
  'errors.bulk.empty': 'יש לבחור קודם לפחות ריפו אחד.',
  'errors.bulk.noStarPermission':
    'הטוקן הזה לא יכול להסיר כוכבים. הסרת כוכב דורשת את הרשאת Starring עם קריאה וכתיבה.',
  'errors.bulk.unstarFailed': 'GitHub לא הסיר את הכוכב מהריפו הזה (HTTP {status}).',
  'errors.bulk.restarFailed': 'GitHub לא סימן שוב את הריפו הזה בכוכב (HTTP {status}).',
  'errors.bulk.undoGone': 'כבר אי אפשר לבטל את הפעולה הזו: היא בת יותר מ-7 ימים, או שכבר בוטלה.',
  'errors.bulk.needsGitHub':
    'הפעולה הזו משנה את הכוכבים שלך ב-GitHub, ולכן היא רצה דרך GitHub, בתקציב שכל הכתיבות של התוסף ל-GitHub חולקות: אחת לשנייה, 60 לדקה ו-450 לשעה.',
  'bulk.warning.createsTag': {
    one: 'ייווצר תג חדש.',
    two: 'ייווצרו שני תגים חדשים.',
    other: 'ייווצרו {count} תגים חדשים.',
  },
  'bulk.warning.turnsGone': {
    one: 'ריפו אחד ייצא מהספרייה. התגים, ההערות והקישורים שלו נשמרים.',
    two: 'שני ריפוזיטוריז ייצאו מהספרייה. התגים, ההערות והקישורים שלהם נשמרים.',
    other: '{count} ריפוזיטוריז ייצאו מהספרייה. התגים, ההערות והקישורים שלהם נשמרים.',
  },
  'bulk.warning.keepsSaved': {
    one: 'ריפו אחד יישאר שמור בתוסף.',
    two: 'שני ריפוזיטוריז יישארו שמורים בתוסף.',
    other: '{count} ריפוזיטוריז יישארו שמורים בתוסף.',
  },
  'bulk.warning.unstarMayLeaveLists':
    'הסרת הכוכב עלולה להוציא את הריפוזיטוריז האלה גם מהרשימות שלך ב-GitHub.',
  'bulk.warning.unstarResetsStarDate':
    'ביטול הפעולה יסמן אותם שוב בכוכב, אבל GitHub יציג אז את יום הביטול כתאריך הכוכב שלהם.',
  // Phase 6 logic review fixes (see bulk.en.ts).
  'errors.bulk.busy': 'הכוכבים כבר משתנים בחלון אחר. אפשר לנסות שוב כשזה יסתיים.',
  'errors.bulk.outcomeUnknown':
    'לא הייתה גישה ל-GitHub, ולכן לא ידוע אם השינוי הזה בוצע. הסנכרון הבא יראה זאת.',
  'errors.bulk.repoMoved': 'GitHub לא מצא את הריפו הזה בשם שלו. ייתכן ששמו השתנה או שהוא הועבר.',
};
