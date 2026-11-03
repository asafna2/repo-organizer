import type { Messages } from './en';

export const he: Messages = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'כוכבים וריפוזיטוריז, במקום אחד',
  'app.version': 'גרסה {version}',
  'app.privacy': 'אין שרת ואין analytics. כל התגים, ההערות והתאריכים נשמרים בדפדפן שלך.',
  'dashboard.placeholder.title': 'הריפוזיטוריז שלך יופיעו כאן',
  'dashboard.placeholder.body': 'חיבור טוקן של GitHub והסנכרון הראשון יגיעו בשלב הבא.',
  'language.toggle.label': 'EN',
  'language.toggle.aria': 'מעבר לאנגלית',
  'repos.count': {
    one: 'ריפו אחד',
    two: 'שני ריפוזיטוריז',
    other: '{count} ריפוזיטוריז',
  },
  // Phase 1, part B: the Catalog theme control and the dashboard demo screen (T1.11, T1.17).
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'ערכת נושא',
  'theme.light': 'בהירה',
  'theme.dark': 'כהה',
  'theme.system': 'מערכת',
  'demo.title': 'כרטיסים לדוגמה',
  'demo.subtitle': 'כך ייראו הריפוזיטוריז שלך אחרי הסנכרון הראשון.',
  'demo.folder.research': 'מחקר',
  'demo.folder.tools': 'כלים',
  'demo.noFolder': 'בלי תיקייה',
  'demo.repo.organizer':
    'תגים, תיקיות, הערות ותאריכי מעקב לריפוזיטוריז שסימנת בכוכב ולריפוזיטוריז שלך.',
  'demo.repo.dotfiles': 'הגדרות של המעטפת, העורך והטרמינל, במקום אחד.',
  'demo.repo.tokens': 'טוקנים של עיצוב וסולמות טיפוגרפיה לסגנון הקטלוג.',
  'demo.tag.extension': 'תוסף-דפדפן',
  'demo.tag.toTry': 'לנסות',
  'demo.tag.selfHosted': 'self-hosted',
  'demo.tag.ui': 'השראה-UI',
  'demo.due.today': 'היום',
  'demo.starred': {
    one: 'סומן לפני יום',
    two: 'סומן לפני יומיים',
    other: 'סומן לפני {count} ימים',
  },
  // Phase 2: errors of the GitHub client, the token and messaging (see en.ts).
  'errors.github.auth':
    'GitHub לא קיבל את הטוקן. ייתכן שהוא שגוי, שפג תוקפו או שבוטל. הנתונים המקומיים שלך בטוחים.',
  'errors.github.rateLimit': 'הגעת למגבלת הבקשות של GitHub. הסנכרון ימשיך אחרי {time}.',
  'errors.github.secondaryRateLimit': 'GitHub ביקש להאט. הסנכרון ינסה שוב בעוד כמה דקות.',
  'errors.github.notModified': 'שום דבר לא השתנה ב-GitHub מאז הבדיקה האחרונה.',
  'errors.github.network': 'אין חיבור ל-GitHub. כדאי לבדוק את החיבור; הסנכרון ינסה שוב אוטומטית.',
  'errors.github.validation': 'GitHub החזיר נתונים בפורמט לא צפוי, והם לא נשמרו.',
  'errors.github.http': 'GitHub החזיר שגיאה (סטטוס {status}).',
  'errors.auth.tokenFormat': 'זה לא נראה כמו טוקן של GitHub. יש להדביק את הטוקן כולו, בלי רווחים.',
  'errors.auth.storage': 'לא הצלחנו לשמור את הטוקן בדפדפן הזה. כדאי לנסות שוב.',
  'errors.messaging.invalid': 'הבקשה לא הובנה.',
  'errors.messaging.forbidden': 'לדף הזה אין הרשאה לשלוח את הבקשה הזו.',
  'errors.messaging.unsupported': 'הפעולה הזו עוד לא זמינה.',
  'errors.messaging.unavailable': 'רכיב הרקע של התוסף לא ענה. כדאי לנסות שוב.',
  'errors.messaging.failed': 'משהו השתבש. כדאי לנסות שוב.',
  // Phase 2, part B: the corpus sync (see en.ts).
  'errors.sync.storage':
    'לא הצלחנו לשמור את הריפוזיטוריז בדפדפן הזה. הסנכרון ינסה שוב מאוחר יותר, ושום דבר לא אבד.',
  'errors.sync.noToken': 'קודם צריך לחבר טוקן של GitHub, ואז לסנכרן.',
  // Phase 3, part A: the user data stores (see en.ts).
  'errors.userData.storage': 'לא הצלחנו לשמור את השינוי בדפדפן הזה. כדאי לנסות שוב.',
  'errors.userData.invalid': 'לא הצלחנו לשמור את השינוי: הנתונים שלו בפורמט לא צפוי.',
  'errors.tags.empty': 'יש להקליד שם לתג.',
  'errors.tags.tooLong': 'שם של תג יכול להכיל עד {max} תווים.',
  'errors.tags.exists': 'כבר יש תג בשם הזה.',
  'errors.tags.mergeSuggested': 'כבר יש תג בשם {name}. למזג את שני התגים?',
  'errors.tags.notFound': 'התג הזה כבר לא קיים.',
  'errors.tags.sameTag': 'אי אפשר למזג תג לתוך עצמו.',
  'errors.notes.tooLong': 'הערה יכולה להכיל עד {max} תווים.',
  'errors.links.empty': 'יש להדביק או להקליד קישור.',
  'errors.links.invalid': 'זו לא כתובת אינטרנט.',
  'errors.links.scheme': 'אפשר לשמור רק קישורים שמתחילים ב-http או ב-https.',
  'errors.links.credentials': 'אי אפשר לשמור קישור עם שם משתמש או סיסמה.',
  'errors.links.tooLong': 'קישור יכול להכיל עד {max} תווים.',
  'errors.links.titleTooLong': 'כותרת של קישור יכולה להכיל עד {max} תווים.',
  'errors.links.limit': 'לריפו או לתיקייה יכולים להיות עד {max} קישורים.',
  'errors.links.duplicate': 'הקישור הזה כבר שמור כאן.',
  'errors.links.notFound': 'הקישור הזה כבר לא קיים.',
  'errors.saved.alreadySourced': 'הריפו הזה כבר בכוכב או בבעלותך, ולכן אין צורך לשמור אותו.',
  // Phase 3, part B: export, import and the refresh of saved repositories (see en.ts).
  'errors.github.graphql': 'GitHub החזיר שגיאה. שום דבר לא השתנה, והרענון ינסה שוב מאוחר יותר.',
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
  // Phase 4, part A: folders, the folder tree and the read import of GitHub Lists (see en.ts).
  'errors.folders.empty': 'יש להקליד שם לתיקייה.',
  'errors.folders.tooLong': 'שם של תיקייה יכול להכיל עד {max} תווים.',
  'errors.folders.descriptionTooLong': 'תיאור של תיקייה יכול להכיל עד {max} תווים.',
  'errors.folders.duplicateName': 'כבר יש כאן תיקייה בשם {name}.',
  'errors.folders.tooDeep': 'אפשר לקנן תיקיות עד {max} רמות.',
  'errors.folders.intoItself': 'אי אפשר להעביר תיקייה לתוך עצמה או לתוך אחת מתת-התיקיות שלה.',
  'errors.folders.parentNotFound': 'התיקייה שאליה רצית להכניס אותה כבר לא קיימת.',
  'errors.folders.notFound': 'התיקייה הזו כבר לא קיימת.',
  'errors.import.invalidTree':
    'הקובץ לא יובא: תיקייה {number} (מזהה {id}) שוברת את עץ התיקיות (לולאה, יותר מ-4 רמות, תיקיית אב חסרה או שתי תת-תיקיות באותו שם). שום דבר לא השתנה.',
  'errors.lists.noAccess':
    'הטוקן הזה לא יכול לקרוא את הרשימות שלך ב-GitHub, ולכן שום רשימה לא יובאה. ייבוא רשימות דורש טוקן classic עם scope user.',
  // Phase 5, part A: follow-up dates and reminders (see en.ts).
  'errors.followUps.notFound': 'אין לריפו הזה תאריך מעקב.',
  'errors.followUps.notOpen': 'המעקב הזה כבר בוצע.',
  'errors.followUps.invalidDate': 'זה לא תאריך תקין.',
  'errors.followUps.inThePast': 'יש לבחור זמן בעתיד.',
  'errors.followUps.reasonTooLong': 'סיבת מעקב יכולה להכיל עד {max} תווים.',
};
