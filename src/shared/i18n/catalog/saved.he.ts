// The Hebrew messages of saved.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { savedEn } from './saved.en';

export const savedHe: CatalogShape<typeof savedEn> = {
  'errors.saved.alreadySourced': 'הריפו הזה כבר בכוכב או בבעלותך, ולכן אין צורך לשמור אותו.',
  'nav.saved': 'שמורים בתוסף',
  'head.saved.title': 'שמורים בתוסף',
  'head.saved.body': 'ריפוזיטוריז ששמרת בלי לסמן בכוכב ב-GitHub. אף אחד חוץ ממך לא רואה אותם.',
  'card.saved': 'שמור בתוסף',
  'saved.notice': 'שמור רק בתוסף. ב-GitHub הוא לא מסומן בכוכב.',
  'saved.star': 'סימון בכוכב ב-GitHub',
  'saved.starring': 'מסמן בכוכב ב-GitHub…',
  'saved.starredNow': 'סומן בכוכב ב-GitHub.',
  'saved.noStarWrite': 'סימון בכוכב דורש טוקן עם ההרשאה האופציונלית Starring: Read and write.',
  'saved.permissions': 'החלפת הטוקן',
  'saved.goneNotice': 'הריפו הזה כבר לא בכוכבים ולא בריפוזיטוריז שלך. אפשר לשמור אותו בספרייה.',
  'saved.save': 'שמירה בתוסף',
  'saved.savingNow': 'מחפש ב-GitHub…',
  'saved.savedNow': 'נשמר בתוסף.',
  'saved.add.title': 'שמירת ריפו',
  'saved.add.label': 'owner/name או קישור ל-GitHub',
  'saved.add.placeholder': 'owner/name',
  'saved.add.submit': 'שמירה',
  'saved.add.done': '{name} נשמר בתוסף.',
  'saved.add.exists': '{name} כבר בספרייה שלך.',
  'saved.add.show': 'הצגה',
  'errors.saved.notRepoName': 'צריך להקליד owner/name, או קישור לריפו ב-github.com.',
  'errors.saved.notFound': 'ב-GitHub אין ריפו {name} שהטוקן הזה רואה. שום דבר לא נשמר.',
  'errors.saved.noToken': 'קודם צריך לחבר טוקן של GitHub.',
  'errors.saved.starFailed': 'GitHub לא סימן את הריפו בכוכב (סטטוס {status}). הוא נשאר שמור בתוסף.',
  'errors.saved.rateLimit': 'מגבלת הבקשות של GitHub נוצלה. אפשר לנסות שוב אחרי {time}.',
  'errors.saved.secondaryRateLimit': 'GitHub ביקש להאט. אפשר לנסות שוב בעוד כמה דקות.',
  'errors.saved.network': 'לא ניתן היה להגיע ל-GitHub. כדאי לבדוק את החיבור ולנסות שוב.',
  'errors.saved.github': 'GitHub החזיר שגיאה. שום דבר לא השתנה. אפשר לנסות שוב מאוחר יותר.',
  'saved.add.notListed':
    'הפרטים של הריפו עוד לא בספרייה. הוא יופיע אחרי הסנכרון הבא של הריפוזיטוריז.',
  'errors.saved.writesBusy':
    'הכתיבות של התוסף ל-GitHub מושהות כרגע או הגיעו למגבלה. אפשר לנסות שוב אחרי {time}.',
  'errors.saved.tooFast': 'יותר מדי שמירות בזמן קצר. אפשר לנסות שוב בעוד דקה.',
};
