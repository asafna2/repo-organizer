// The Hebrew messages of tag-share.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { tagShareEn } from './tag-share.en';

export const tagShareHe: CatalogShape<typeof tagShareEn> = {
  'tagShare.count.repos': { one: 'ריפו אחד', two: 'שני ריפוזיטוריז', other: '{count} ריפוזיטוריז' },
  'tagShare.count.notes': { one: 'הערה אחת', two: 'שתי הערות', other: '{count} הערות' },
  'tagShare.count.links': { one: 'קישור אחד', two: 'שני קישורים', other: '{count} קישורים' },
  'tagShare.count.fresh': { one: 'אחד חדש', two: 'שניים חדשים', other: '{count} חדשים' },
  'tagShare.count.of': '({count})',
  'tagShare.more': { one: 'ועוד אחד', two: 'ועוד שניים', other: 'ועוד {count}' },
  'tagShare.export.button': 'ייצוא',
  'tagShare.export.form': 'ייצוא של {name}',
  'tagShare.export.title': 'ייצוא של {name} לקובץ',
  'tagShare.export.checking': 'בודקים ב-GitHub אילו ריפוזיטוריז ציבוריים…',
  'tagShare.export.gets': {
    one: 'בקובץ ייכנס ריפו אחד:',
    two: 'בקובץ ייכנסו שני ריפוזיטוריז:',
    other: 'בקובץ ייכנסו {count} ריפוזיטוריז:',
  },
  'tagShare.export.whoGets':
    'מי שיקבל את הקובץ יוכל לייבא אותו ל-Repo Organizer, ויראה את כל מה שיש בו.',
  'tagShare.export.what': 'מה ייכנס לקובץ',
  'tagShare.export.notes': 'הערות',
  'tagShare.export.links': 'קישורים',
  'tagShare.export.privateOut': {
    one: 'ריפו פרטי אחד לא ייכנס לקובץ',
    two: 'שני ריפוזיטוריז פרטיים לא ייכנסו לקובץ',
    other: '{count} ריפוזיטוריז פרטיים לא ייכנסו לקובץ',
  },
  'tagShare.export.privateOne':
    'הריפו {name} פרטי. רק ריפו ציבורי יכול להיכנס לקובץ: הבעלים שלו יכולים להפוך אותו לציבורי בהגדרות שלו ב-GitHub (Settings), בתחתית העמוד, תחת Change visibility.',
  'tagShare.export.privateMany':
    'רק ריפו ציבורי יכול להיכנס לקובץ: הבעלים של ריפו יכולים להפוך אותו לציבורי בהגדרות שלו ב-GitHub (Settings), בתחתית העמוד, תחת Change visibility.',
  'tagShare.export.openSettings': 'פתיחת ההגדרות שלו ב-GitHub',
  'tagShare.export.openSettingsOf': 'פתיחת ההגדרות של {name} ב-GitHub',
  'tagShare.export.checkAgain': 'בדיקה חוזרת',
  'tagShare.export.privateData': {
    one: 'גם ההערה והקישורים שלו לא ייכנסו.',
    two: 'גם ההערות והקישורים שלהם לא ייכנסו.',
    other: 'גם ההערות והקישורים שלהם לא ייכנסו.',
  },
  'tagShare.export.heldLinks': {
    one: 'קישור אחד מוביל לריפו פרטי, או לריפו ש-GitHub לא אישר שהוא ציבורי, או מזכיר ריפו כזה, ולכן גם הוא לא ייכנס.',
    two: 'שני קישורים מובילים לריפו פרטי, או לריפו ש-GitHub לא אישר שהוא ציבורי, או מזכירים ריפו כזה, ולכן גם הם לא ייכנסו.',
    other:
      '{count} קישורים מובילים לריפו פרטי, או לריפו ש-GitHub לא אישר שהוא ציבורי, או מזכירים ריפו כזה, ולכן גם הם לא ייכנסו.',
  },
  'tagShare.export.heldNotes': {
    one: 'הערה אחת מזכירה ריפו פרטי, או ריפו ש-GitHub לא אישר שהוא ציבורי, ולכן גם היא לא תיכנס.',
    two: 'שתי הערות מזכירות ריפו פרטי, או ריפו ש-GitHub לא אישר שהוא ציבורי, ולכן גם הן לא ייכנסו.',
    other:
      '{count} הערות מזכירות ריפו פרטי, או ריפו ש-GitHub לא אישר שהוא ציבורי, ולכן גם הן לא ייכנסו.',
  },
  'tagShare.export.review': 'לקרוא את ההערות והקישורים שייכנסו',
  'tagShare.export.changed':
    'התשובה של GitHub השתנתה מאז שהרשימה הוצגה, ולכן לא נוצר קובץ. כדאי לעבור שוב על הרשימה, ואז להוריד.',
  'tagShare.export.tagNameHeld':
    'שם התג מזכיר ריפו פרטי, או ריפו ש-GitHub לא אישר שהוא ציבורי, ולכן אי אפשר ליצור קובץ. קודם צריך לשנות את שם התג.',
  'tagShare.export.missing': {
    one: 'GitHub לא מצא ריפו אחד, ולכן הוא לא ייכנס: {names}.',
    two: 'GitHub לא מצא שני ריפוזיטוריז, ולכן הם לא ייכנסו: {names}.',
    other: 'GitHub לא מצא {count} ריפוזיטוריז, ולכן הם לא ייכנסו: {names}.',
  },
  'tagShare.export.none':
    'אף ריפו בתג הזה לא יכול להיכנס לקובץ: כל אחד מהם פרטי, או ש-GitHub לא מצא אותו.',
  'tagShare.export.failed': 'לא הצלחנו לבדוק את הריפוזיטוריז ב-GitHub, ולכן לא נוצר קובץ.',
  'tagShare.export.tooLarge':
    'הקובץ יהיה גדול מדי לייבוא: יותר מ-{max} MB, או יותר מ-{repos} ריפוזיטוריז. אפשר להוריד את הסימון מהערות או מקישורים, או לפצל את התג.',
  'tagShare.export.download': 'הורדת הקובץ',
  'tagShare.export.cancel': 'ביטול',
  'tagShare.export.tryAgain': 'ניסיון נוסף',
  'tagShare.export.saved': 'נשמר בהורדות: {file}',
  'tagShare.export.savedWhat': '{repos}, {notes}, {links}.',
  'tagShare.export.savedPrivate': {
    one: 'הריפו הפרטי לא נכנס.',
    two: 'שני הריפוזיטוריז הפרטיים לא נכנסו.',
    other: '{count} הריפוזיטוריז הפרטיים לא נכנסו.',
  },
  'tagShare.export.savedMissing': {
    one: 'ריפו אחד ש-GitHub לא מצא לא נכנס.',
    two: 'שני ריפוזיטוריז ש-GitHub לא מצא לא נכנסו.',
    other: '{count} ריפוזיטוריז ש-GitHub לא מצא לא נכנסו.',
  },
  'tagShare.import.button': 'ייבוא תג',
  'tagShare.import.choose': 'בחירת קובץ של תג',
  'tagShare.import.settingsHint':
    'קיבלת ממישהו קובץ של תג? אפשר לייבא אותו: הריפוזיטוריז, ההערות והקישורים שבו יצטרפו לספרייה.',
  'tagShare.import.reading': 'קוראים את הקובץ ובודקים את הריפוזיטוריז שלו ב-GitHub…',
  'tagShare.import.importing': 'מייבאים…',
  'tagShare.import.title': 'ייבוא התג {name}',
  'tagShare.import.from': 'מתוך הקובץ {file}, שנוצר ב-{date}: {repos}, {notes}, {links}.',
  'tagShare.import.list': 'מה יקרה לכל ריפו',
  'tagShare.import.new': 'חדש',
  'tagShare.import.inLibrary': 'בספרייה שלך',
  'tagShare.import.row.saved': 'יישמר בתוסף',
  'tagShare.import.row.savedNote': 'יישמר בתוסף, עם ההערה שלו',
  'tagShare.import.row.savedLinks': 'יישמר בתוסף, עם {links}',
  'tagShare.import.row.savedNoteLinks': 'יישמר בתוסף, עם ההערה שלו ועם {links}',
  'tagShare.import.row.tag': 'יקבל את התג',
  'tagShare.import.row.tagNote': 'יקבל את התג ואת ההערה',
  'tagShare.import.row.tagLinks': 'יקבל את התג ועוד {links}',
  'tagShare.import.row.tagNoteLinks': 'יקבל את התג, את ההערה ועוד {links}',
  'tagShare.import.row.under': 'יש לך הערה עליו: ההערה שלך נשארת, וההערה מהקובץ תיכנס מתחתיה.',
  'tagShare.import.row.tooLong': 'ההערה מהקובץ לא נכנסת מתחת להערה שלך, ולכן היא לא תיכנס.',
  'tagShare.import.missing': {
    one: 'GitHub לא מצא ריפו אחד מהקובץ, ולכן הוא לא ייכנס: {names}.',
    two: 'GitHub לא מצא שני ריפוזיטוריז מהקובץ, ולכן הם לא ייכנסו: {names}.',
    other: 'GitHub לא מצא {count} ריפוזיטוריז מהקובץ, ולכן הם לא ייכנסו: {names}.',
  },
  'tagShare.import.none': 'GitHub לא מצא אף ריפו מהקובץ, ולכן אין מה לייבא.',
  'tagShare.import.name': 'שם התג',
  'tagShare.import.nameHint': 'אם כבר יש לך תג בשם הזה, הריפוזיטוריז יצטרפו אליו.',
  'tagShare.import.nameJoins': 'כבר יש לך את התג {name}: הריפוזיטוריז יצטרפו אליו.',
  'tagShare.import.go': 'ייבוא',
  'tagShare.import.cancel': 'ביטול',
  'tagShare.import.error.too-large': 'הקובץ גדול מדי בשביל קובץ של תג (יותר מ-{max} MB).',
  'tagShare.import.error.not-json': 'זה לא קובץ של תג: לא הצלחנו לקרוא אותו ככזה.',
  'tagShare.import.error.not-tag-file': 'זה לא קובץ של תג. קובץ של תג נוצר בכפתור ייצוא שבראש התג.',
  'tagShare.import.error.full-export':
    'זה קובץ של ייצוא מלא. אפשר לייבא אותו בהגדרות, תחת ייצוא וייבוא.',
  'tagShare.import.error.newer':
    'קובץ התג הזה נוצר בגרסה חדשה יותר של Repo Organizer. צריך לעדכן את התוסף, ואז לייבא אותו.',
  'tagShare.import.error.invalid': 'קובץ התג הזה פגום או ששונה ידנית, ולכן אי אפשר לייבא אותו.',
  'tagShare.import.error.unreadable': 'הדפדפן לא הצליח לקרוא את הקובץ. כדאי לנסות שוב.',
  'tagShare.import.failed': 'לא הצלחנו לבדוק ב-GitHub את הריפוזיטוריז של הקובץ.',
  'tagShare.import.done': 'התג {name} יובא: {repos}, {notes}, {links}.',
  'tagShare.import.doneFresh': 'התג {name} יובא: {repos} ({fresh}), {notes}, {links}.',
  'tagShare.import.undo': 'ביטול הייבוא',
  'tagShare.import.undone': 'הייבוא בוטל.',
  'tagShare.import.undoneKept': {
    one: 'הערה ששינית אחרי הייבוא נשארת כמו שהיא.',
    two: 'שתי הערות ששינית אחרי הייבוא נשארות כמו שהן.',
    other: '{count} הערות ששינית אחרי הייבוא נשארות כמו שהן.',
  },
  'tagShare.import.undoneTagKept': 'התג נשאר, כי יש עכשיו ריפוזיטוריז אחרים שיש להם אותו.',
  'tagShare.import.undoFailed': {
    one: 'הייבוא בוטל, חוץ משינוי אחד שלא הצלחנו להחזיר.',
    two: 'הייבוא בוטל, חוץ משני שינויים שלא הצלחנו להחזיר.',
    other: 'הייבוא בוטל, חוץ מ-{count} שינויים שלא הצלחנו להחזיר.',
  },
};
