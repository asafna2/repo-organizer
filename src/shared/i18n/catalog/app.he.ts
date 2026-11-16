// The Hebrew messages of app.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { appEn } from './app.en';

export const appHe: CatalogShape<typeof appEn> = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'כוכבים וריפוזיטוריז, במקום אחד',
  'app.version': 'גרסה {version}',
  'app.privacy': 'אין שרת ואין analytics. כל התגים, ההערות והתאריכים נשמרים בדפדפן שלך.',
  'language.toggle.label': 'EN',
  'language.toggle.aria': 'מעבר לאנגלית',
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'ערכת נושא',
  'theme.light': 'בהירה',
  'theme.dark': 'כהה',
  'theme.system': 'מערכת',
  'errors.messaging.invalid': 'הבקשה לא הובנה.',
  'errors.messaging.forbidden': 'לדף הזה אין הרשאה לשלוח את הבקשה הזו.',
  'errors.messaging.unsupported': 'הפעולה הזו עוד לא זמינה.',
  'errors.messaging.unavailable': 'רכיב הרקע של התוסף לא ענה. כדאי לנסות שוב.',
  'errors.messaging.failed': 'משהו השתבש. כדאי לנסות שוב.',
  'errors.messaging.outdated':
    'התוסף עודכן, אבל הגרסה הקודמת שלו עדיין רצה. צריך לטעון אותו מחדש בדף התוספים ואז לרענן את הדף הזה.',
  'common.newTab': '(נפתח בטאב חדש)',
  'common.none': '—',
  'header.settings': 'הגדרות',
  'header.library': 'חזרה לספרייה',
  'sidebar.label': 'סרגל צד',
  'errors.userData.storage': 'לא הצלחנו לשמור את השינוי בדפדפן הזה. כדאי לנסות שוב.',
  'errors.userData.invalid': 'לא הצלחנו לשמור את השינוי: הנתונים שלו בפורמט לא צפוי.',
  'errors.userData.read':
    'לא ניתן היה לקרוא בדפדפן הזה את התגים, ההערות, הקישורים והתיקיות, ולכן הספרייה לא מציגה אותם. כדאי לטעון את הדף מחדש.',
};
