// The Hebrew messages of owners.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { ownersEn } from './owners.en';

export const ownersHe: CatalogShape<typeof ownersEn> = {
  'owners.title': 'ארגונים',
  'owners.auto': 'אוטומטי, לפי הבעלים',
  'owners.more': {
    one: 'עוד בעלים אחד',
    two: 'עוד שני בעלים',
    other: 'עוד {count} בעלים',
  },
  'owners.less': 'פחות',
  'owners.kicker': 'בעלים',
  'owners.sub': 'קבוצה אוטומטית: כל מה שיש לך מהבעלים האלה, מסומן בכוכב, שלך או שמור בתוסף.',
  'owners.link': 'הדף של {login} ב-GitHub',
  'errors.ownerImport.notOwnerPage': 'יש לפתוח את הדף של המשתמש או הארגון כדי להוסיף ממנו.',
  'errors.ownerImport.notFound': 'אין ב-GitHub משתמש או ארגון בשם הזה.',
  'errors.ownerImport.notListed':
    'חלק מהריפוזיטוריז שנבחרו אינם ריפוזיטוריז ציבוריים של הבעלים האלה. שום דבר לא השתנה.',
  'errors.ownerImport.batchNotFound': 'הייבוא הזה כבר לא קיים.',
  'errors.ownerImport.pending': 'אפשר לבטל רק אחרי שכל הכוכבים של הייבוא הזה נכתבו.',
  'errors.ownerImport.undone': 'הייבוא הזה כבר בוטל.',
  'errors.ownerImport.otherDevice': 'הייבוא הזה נעשה במכשיר אחר; אפשר לבטל אותו שם.',
  'errors.ownerImport.noStarPermission':
    'הטוקן הזה לא יכול לסמן ריפוזיטוריז בכוכב, ולכן אלה שעוד לא סומנו נשארו בחוץ. סימון בכוכב דורש את ההרשאה Starring עם קריאה וכתיבה.',
  'errors.ownerImport.undoIncomplete':
    'חלק מהכוכבים של הייבוא הזה לא הוסרו. אפשר לבטל שוב כדי לנסות את השאר.',
};
