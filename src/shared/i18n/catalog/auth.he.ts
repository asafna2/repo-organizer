// The Hebrew messages of auth.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { authEn } from './auth.en';

export const authHe: CatalogShape<typeof authEn> = {
  'errors.auth.tokenFormat': 'זה לא נראה כמו טוקן של GitHub. יש להדביק את הטוקן כולו, בלי רווחים.',
  'errors.auth.storage': 'לא הצלחנו לשמור את הטוקן בדפדפן הזה. כדאי לנסות שוב.',
  'auth.invalid.title': 'GitHub כבר לא מקבל את הטוקן',
  'auth.invalid.body': 'הסנכרון נעצר, והנתונים המקומיים שלך בטוחים. כדי להמשיך צריך לחבר טוקן חדש.',
  'auth.invalid.action': 'חיבור טוקן חדש',
  'onboarding.steps': 'שלבי ההתקנה',
  'onboarding.step.welcome': 'ברוכים הבאים',
  'onboarding.step.token': 'טוקן גישה',
  'onboarding.step.sync': 'סנכרון ראשון',
  'onboarding.step.done': '(הושלם)',
  'onboarding.welcome.title': 'הכוכבים והריפוזיטוריז שלך ב-GitHub, במקום אחד',
  'onboarding.welcome.body':
    'Repo Organizer שומר את כל הריפוזיטוריז שסימנת בכוכב ואת כל הריפוזיטוריז שלך ברשימה אחת שאפשר לחפש ולסנן, בדפדפן הזה.',
  'onboarding.start': 'מתחילים',
  'onboarding.token.title': 'חיבור ל-GitHub',
  'onboarding.token.intro':
    'התוסף קורא את הכוכבים והריפוזיטוריז שלך ישירות מ-{host}, עם טוקן אישי שרק אתה יוצר. אין שרת באמצע.',
  'onboarding.back': 'הקודם',
  'onboarding.continue': 'המשך לסנכרון ראשון',
  'onboarding.sync.title': 'סנכרון ראשון',
  'onboarding.sync.body':
    'התוסף קורא עכשיו את הכוכבים והריפוזיטוריז שלך. כמה אלפים לוקחים בערך דקה, ואפשר להתחיל לעיין כבר עכשיו.',
  'onboarding.sync.open': 'פתיחת הספרייה',
  'onboarding.sync.result': {
    one: 'בספרייה עכשיו: {stars} וריפו אחד שלך',
    other: 'בספרייה עכשיו: {stars} ו-{count} ריפוזיטוריז שלך',
  },
  'onboarding.sync.stars': {
    one: 'כוכב אחד',
    other: '{count} כוכבים',
  },
  'token.steps.create': 'יוצרים טוקן מסוג fine-grained ב-GitHub',
  'token.steps.createLink': 'פתיחת דף יצירת הטוקן',
  'token.steps.access': 'תחת {section} בוחרים {choice}',
  'token.steps.label': 'איך יוצרים את הטוקן',
  'token.steps.name': 'נותנים לו שם, למשל {name}, וקובעים תוקף של 90 יום לכל היותר',
  'token.steps.repoTab':
    'בלשונית {tab} לוחצים {button}, מוסיפים את {permission} ובוחרים {level}. {auto} נוסף לבד.',
  'token.steps.accountTab':
    'בלשונית {tab} לוחצים {button}, מוסיפים את {permission} ובוחרים {level}.',
  'token.steps.generate': 'לוחצים פעם אחת על {button}, ומדביקים את הטוקן למטה',
  'perm.tab': 'לשונית',
  'perm.auto': 'נוסף לבד',
  'token.label': 'הטוקן',
  'token.check': 'בדיקת הטוקן',
  'token.checking': 'בודק את הטוקן…',
  'token.results': 'תוצאת הבדיקה',
  'token.ok': 'תקין',
  'token.off': 'כבוי',
  'token.result.login': 'מחובר בתור {login}',
  'token.result.stars': 'קריאת הכוכבים ותאריכי הסימון',
  'token.result.private': 'הריפוזיטוריז שלך, כולל פרטיים ו-forks',
  'token.result.publicOnly':
    'הריפוזיטוריז הציבוריים שלך ו-forks. לא חזר אף ריפו פרטי: הטוקן לא יכול לקרוא אותם, או שאין בחשבון כאלה.',
  'token.result.starWrite': 'הסרת כוכבים בכמות: כבוי, אפשר להוסיף אחר כך',
  'token.result.gists': 'סנכרון בין מכשירים: כבוי, אפשר להוסיף אחר כך',
  'perm.title': 'ההרשאות שהתוסף מבקש',
  'perm.permission': 'הרשאה',
  'perm.access': 'רמה',
  'perm.why': 'בשביל מה',
  'perm.optional': 'אופציונלי',
  'perm.starring': 'לקרוא את הכוכבים ואת תאריך הסימון',
  'perm.repoAccess': 'לכלול גם את הריפוזיטוריז הפרטיים שלך, לא רק את הציבוריים',
  'perm.metadata': 'לראות את הריפוזיטוריז שלך, כולל פרטיים ו-forks',
  'perm.contents': 'מבוקשת בינתיים, עד שבדיקה תראה אם ריפוזיטוריז פרטיים צריכים אותה',
  'perm.starWrite': 'סימון והסרה של כוכבים בכמות, עם תצוגה מקדימה וביטול (בגרסה מאוחרת יותר)',
  'perm.gists': 'סנכרון בין מכשירים, דרך Gist סודי משלך (בגרסה מאוחרת יותר)',
  'privacy.title': 'פרטיות',
  'privacy.noServer':
    'אין שרת ואין analytics. התוסף מדבר רק עם ה-API של GitHub, וכל מה שמוסיפים נשאר בדפדפן הזה.',
  'privacy.tokenTitle': 'איך הטוקן נשמר',
  'privacy.tokenBody':
    'הטוקן נשמר רק בדפדפן הזה. הוא מוסתר, לא סודי: הוא מוסווה, אבל מי שיש לו גישה לפרופיל הדפדפן יכול לשחזר אותו. לכן מבקשים מעט הרשאות ותוקף קצר.',
  'privacy.never.server': 'לא נשלח לשום שרת חוץ מ-{host}',
  'privacy.never.export': 'לא נכנס לייצוא JSON או ל-Gist',
  'privacy.never.pages': 'לא נגיש לקוד שהתוסף מריץ בתוך {host}',
  'privacy.manage': 'ניהול וביטול טוקנים ב-GitHub',
};
