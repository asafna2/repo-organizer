// The Hebrew messages of export-import.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { exportImportEn } from './export-import.en';

export const exportImportHe: CatalogShape<typeof exportImportEn> = {
  'errors.export.storage':
    'לא הצלחנו לקרוא את הנתונים שלך בדפדפן הזה, ולכן לא נוצר קובץ ייצוא. כדאי לנסות שוב.',
  'errors.export.invalidData': 'חלק מה{collection} בפורמט לא צפוי, ולכן לא נוצר קובץ ייצוא.',
  'errors.import.tooLarge': 'הקובץ גדול מ-{max} MB, ולכן הוא לא יובא. שום דבר לא השתנה.',
  'errors.import.notJson': 'הקובץ אינו קובץ JSON תקין, ולכן הוא לא יובא. שום דבר לא השתנה.',
  'errors.import.notExport':
    'הקובץ אינו קובץ ייצוא של Repo Organizer, ולכן הוא לא יובא. שום דבר לא השתנה.',
  'errors.import.malformed': 'קובץ הייצוא חסר או פגום, ולכן הוא לא יובא. שום דבר לא השתנה.',
  'errors.import.futureVersion':
    'הקובץ נוצר בגרסה חדשה יותר של התוסף (פורמט {version}). יש לעדכן את התוסף ולנסות שוב. שום דבר לא השתנה.',
  'errors.import.invalidRecord':
    'הקובץ לא יובא: פריט {number} ב{collection} (מזהה {id}) לא תקין. שום דבר לא השתנה.',
  'errors.import.forbiddenLink':
    'הקובץ לא יובא: קישור {number} (מזהה {id}) אינו כתובת http או https. שום דבר לא השתנה.',
  'errors.import.duplicateRecord':
    'הקובץ לא יובא: פריט {number} ב{collection} (מזהה {id}) מופיע פעמיים. שום דבר לא השתנה.',
  'errors.import.unsupportedContent':
    'הקובץ כולל {collection}, ועדיין אין בגרסה הזו תמיכה בייבוא של הנתונים האלה. שום דבר לא השתנה.',
  'errors.import.storage':
    'לא הצלחנו לשמור את הייבוא בדפדפן הזה. שום דבר לא השתנה. כדאי לנסות שוב.',
  'errors.import.backupNotFound': 'אי אפשר לבטל את הייבוא הזה, כי הגיבוי שלו כבר לא קיים.',
  'export.collection.repoRefs': 'הפניות לריפוזיטוריז',
  'export.collection.tags': 'תגים',
  'export.collection.repoTags': 'תגים על ריפוזיטוריז',
  'export.collection.notes': 'הערות',
  'export.collection.followUps': 'תאריכי מעקב',
  'export.collection.folders': 'תיקיות',
  'export.collection.folderItems': 'ריפוזיטוריז בתיקיות',
  'export.collection.links': 'קישורים',
  'export.collection.savedRepos': 'ריפוזיטוריז שמורים',
  'export.collection.importBatches': 'ייבואים מדפי בעלים',
  'export.title': 'גיבוי ושחזור',
  'export.body':
    'התגים, ההערות, הקישורים והריפוזיטוריז השמורים נמצאים רק בדפדפן הזה. אפשר לייצא אותם לקובץ JSON, ולייבא קובץ כדי לשחזר או למזג.',
  'export.action': 'ייצוא JSON',
  'export.working': 'מייצא…',
  'export.done': 'הקובץ {file} יוצא.',
  'export.last': 'ייצוא אחרון: {when}',
  'export.never': 'עדיין לא בוצע ייצוא.',
  'export.banner.never': 'התגים, ההערות והקישורים שלך קיימים רק בדפדפן הזה. כדאי לייצא קובץ גיבוי.',
  'export.banner.stale': 'לא בוצע ייצוא כבר 14 יום. כדאי לייצא קובץ חדש.',
  'export.banner.action': 'ייצוא עכשיו',
  'export.banner.more': 'גיבוי וייבוא',
  'import.file': 'ייבוא קובץ JSON',
  'import.mode': 'איך לייבא',
  'import.mode.merge': 'מיזוג עם הנתונים שלך',
  'import.mode.replace': 'החלפת הנתונים שלך',
  'import.replaceWarning': 'החלפה מוחקת תגים, הערות, קישורים ושמורים שאין בקובץ.',
  'import.preview': 'לפני הייבוא',
  'import.preview.from': 'יוצא בגרסה {version}.',
  'import.preview.row': '{collection}: {added} חדשים, {updated} מעודכנים, {unchanged} ללא שינוי',
  'import.preview.rowRemoved':
    '{collection}: {added} חדשים, {updated} מעודכנים, {unchanged} ללא שינוי, {removed} יימחקו',
  'import.preview.unknown': {
    one: 'ריפו אחד עוד לא בספרייה. הוא יופיע אחרי הסנכרון הבא.',
    two: 'שני ריפוזיטוריז עוד לא בספרייה. הם יופיעו אחרי הסנכרון הבא.',
    other: '{count} ריפוזיטוריז עוד לא בספרייה. הם יופיעו אחרי הסנכרון הבא.',
  },
  'import.confirm': 'ייבוא',
  'import.cancel': 'ביטול',
  'import.working': 'מייבא…',
  'import.done': 'הקובץ יובא. הנתונים שלך מלפני הייבוא גובו.',
  'import.undo': 'ביטול הייבוא',
  'import.undoWarning': 'הביטול משחזר את הנתונים כפי שהיו לפני הייבוא. שינויים שנעשו מאז יאבדו.',
  'import.undone': 'הייבוא בוטל.',
  'errors.import.futureStamp':
    'הקובץ לא יובא: פריט {number} ב{collection} (מזהה {id}) מתוארך ליותר מיום אחד בעתיד. כדאי לבדוק את השעון של המכשיר שיצר אותו. שום דבר לא השתנה.',
  'errors.import.futureExport':
    'הקובץ לא יובא: הוא מתוארך ליותר מיום אחד בעתיד. כדאי לבדוק את השעון של המכשיר שיצר אותו. שום דבר לא השתנה.',
  'errors.import.tooMany':
    'הקובץ לא יובא: יש בו יותר מ-{max} {collection}, יותר ממה שהתוסף שומר. שום דבר לא השתנה.',
  'export.tooLargeForImport':
    'קובץ הייצוא גדול מ-{max} MB, הגודל המרבי שייבוא קורא. כדאי לשמור אותו כגיבוי; אי אפשר לייבא אותו בחזרה כמו שהוא.',
  'export.privacy':
    'הקובץ כולל את השמות של הריפוזיטוריז הפרטיים שלך ואת הכתובת של כל קישור, גם קישורי שיתוף שאפשר לפתוח בעזרת הקישור בלבד. כדאי לשמור את הקובץ במקום פרטי.',
  'export.lastExportNotSaved':
    'הקובץ יוצא, אבל הדפדפן הזה לא הצליח לשמור את זמן הייצוא, ולכן התזכורת עשויה להופיע שוב.',
  'export.banner.dismiss': 'סגירה',
  'errors.import.invalidTree':
    'הקובץ לא יובא: תיקייה {number} (מזהה {id}) שוברת את עץ התיקיות (לולאה, יותר מ-4 רמות, תיקיית אב חסרה או שתי תת-תיקיות באותו שם). שום דבר לא השתנה.',
  'import.preview.treeRepairs': {
    one: 'תיקייה אחת תועבר או תקבל שם חדש, כדי שעץ התיקיות יישאר תקין.',
    two: 'שתי תיקיות יועברו או יקבלו שם חדש, כדי שעץ התיקיות יישאר תקין.',
    other: '{count} תיקיות יועברו או יקבלו שם חדש, כדי שעץ התיקיות יישאר תקין.',
  },
  'import.preview.crowdedLinks': {
    one: 'לריפו או לתיקייה אחת יהיו יותר מ-{max} קישורים. הוספת קישור שם תיחסם עד שיוסרו כמה.',
    two: 'לשני ריפוזיטוריז או תיקיות יהיו יותר מ-{max} קישורים. הוספת קישור שם תיחסם עד שיוסרו כמה.',
    other:
      'ל-{count} ריפוזיטוריז או תיקיות יהיו יותר מ-{max} קישורים. הוספת קישור שם תיחסם עד שיוסרו כמה.',
  },
};
