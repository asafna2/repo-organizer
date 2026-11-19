// The Hebrew messages of gist-sync.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { gistSyncEn } from './gist-sync.en';

export const gistSyncHe: CatalogShape<typeof gistSyncEn> = {
  'errors.gist.permission':
    'הטוקן לא יכול להשתמש ב-Gists. צריך לתת לו את הרשאת החשבון "Gists: Read and write", ואז להפעיל שוב את הסנכרון. הסנכרון כבוי.',
  'errors.gist.deleted':
    'ה-Gist של הסנכרון כבר לא נמצא ב-GitHub. הסנכרון כבוי; הפעלה מחדש יוצרת Gist חדש.',
  'errors.gist.public':
    'ה-Gist שנמצא ציבורי, והסנכרון משתמש רק ב-Gist סודי. הסנכרון כבוי; שום דבר לא נכתב.',
  'errors.gist.notSyncData':
    'ה-Gist לא מכיל נתוני סנכרון של Repo Organizer. הסנכרון כבוי; שום דבר לא נכתב.',
  'errors.gist.futureVersion':
    'גרסה חדשה יותר של התוסף כתבה את ה-Gist. צריך לעדכן כאן את התוסף; שום דבר לא נכתב.',
  'errors.gist.malformed': 'הנתונים ב-Gist פגומים. שום דבר לא השתנה במכשיר הזה.',
  'errors.gist.incomplete': 'חלק מהנתונים ב-Gist חסר. שום דבר לא השתנה במכשיר הזה.',
  'errors.gist.tooLarge': 'הנתונים גדולים מדי בשביל Gist הסנכרון. שום דבר לא נכתב.',
  'errors.gist.invalidData': 'חלק מהנתונים במכשיר הזה לא עברו בדיקה. שום דבר לא נשלח.',
  'errors.gist.verifyFailed':
    'לא הצלחנו לקרוא את ה-Gist בחזרה כמו שנכתב. הסנכרון כבוי; אפשר לנסות להפעיל אותו שוב.',
  'errors.gist.race': 'מכשיר אחר המשיך לכתוב ל-Gist. הסנכרון הבא ינסה שוב.',
  'errors.gist.storage': 'לא הצלחנו לכתוב למסד הנתונים. שום דבר לא השתנה במכשיר הזה.',
  'errors.gist.off': 'סנכרון ה-Gist כבוי.',
  'errors.gist.busy': 'סנכרון Gist כבר רץ.',
  'errors.gist.conflictNotFound': 'עותק הקונפליקט הזה כבר לא כאן.',
  'errors.gist.fileCut':
    'GitHub שלח חלק מנתוני ה-Gist קטוע, ולכן לא היה אפשר לקרוא אותו. שום דבר לא השתנה במכשיר הזה.',
  'errors.gist.massDelete':
    'הסנכרון הזה היה מוחק הרבה פריטים במכשיר הזה. שום דבר לא השתנה: אפשר לפתוח את לוח הבקרה ולאשר הרצה אחת.',
  'errors.gist.unexpected': 'סנכרון ה-Gist נעצר בשגיאה לא צפויה. שום דבר לא השתנה במכשיר הזה.',
  'errors.gist.noGist': 'אין Gist סנכרון למחיקה.',
  'errors.gist.nothingToConfirm': 'אין סנכרון שמחכה לאישור.',
  'errors.gist.confirmChanged':
    'מה שהסנכרון הזה היה מוחק השתנה מאז האישור. שום דבר לא השתנה: אפשר לבדוק את המספרים החדשים ולאשר שוב.',
  'errors.gist.conflictsFull':
    'יותר מדי עותקי קונפליקט מחכים. שום דבר לא השתנה במכשיר הזה: אפשר ליישב חלק מהעותקים ולסנכרן שוב.',
  'errors.gist.restoreFailed': 'לא הצלחנו לשחזר את הגיבוי. שום דבר לא השתנה במכשיר הזה.',
  'errors.gist.backupNotFound': 'הגיבוי הזה כבר לא כאן.',
  'gist.warning.secretNotPrivate':
    'Gist סודי אינו פרטי: כל מי שיש לו את הכתובת שלו יכול לקרוא אותו. זה כולל את ההערות, שמות התגים, שמות התיקיות והתיאורים שלהן, והקישורים עם הכותרות שלהם, כולל קישורי שיתוף שכל מי שיש לו את הקישור יכול לפתוח. GitHub גם שומר כל גרסה קודמת של ה-Gist עד שמוחקים אותו. שמות של ריפוזיטוריז פרטיים, קישורים אליהם ורשימות GitHub פרטיות אף פעם לא נכתבים אליו.',
  'gist.notice.clamped': {
    one: 'לפריט אחד ב-Gist היה תאריך רחוק בעתיד; הוא שונה לעכשיו.',
    two: 'לשני פריטים ב-Gist היה תאריך רחוק בעתיד; הם שונו לעכשיו.',
    other: 'ל-{count} פריטים ב-Gist היה תאריך רחוק בעתיד; הם שונו לעכשיו.',
  },
  'gist.notice.duplicates': {
    one: 'נמצא בחשבון עוד Gist סנכרון אחד; המכשיר הזה מסתנכרן עם הוותיק ביותר.',
    two: 'נמצאו בחשבון עוד שני Gists סנכרון; המכשיר הזה מסתנכרן עם הוותיק ביותר.',
    other: 'נמצאו בחשבון עוד {count} Gists סנכרון; המכשיר הזה מסתנכרן עם הוותיק ביותר.',
  },
  'gist.notice.treeRepaired': {
    one: 'הסנכרון תיקן תיקייה אחת שהמקום שלה כבר לא התאים לעץ.',
    two: 'הסנכרון תיקן שתי תיקיות שהמקום שלהן כבר לא התאים לעץ.',
    other: 'הסנכרון תיקן {count} תיקיות שהמקום שלהן כבר לא התאים לעץ.',
  },
  'gist.notice.sizeNear': 'נתוני הסנכרון קרובים לגודל שה-Gist מאפשר.',
};
