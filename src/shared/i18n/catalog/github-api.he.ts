// The Hebrew messages of github-api.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { githubApiEn } from './github-api.en';

export const githubApiHe: CatalogShape<typeof githubApiEn> = {
  'errors.github.auth':
    'GitHub לא קיבל את הטוקן. ייתכן שהוא שגוי, שפג תוקפו או שבוטל. הנתונים המקומיים שלך בטוחים.',
  'errors.github.rateLimit': 'הגעת למגבלת הבקשות של GitHub. הסנכרון ימשיך אחרי {time}.',
  'errors.github.secondaryRateLimit': 'GitHub ביקש להאט. הסנכרון ינסה שוב בעוד כמה דקות.',
  'errors.github.notModified': 'שום דבר לא השתנה ב-GitHub מאז הבדיקה האחרונה.',
  'errors.github.network': 'אין חיבור ל-GitHub. כדאי לבדוק את החיבור; הסנכרון ינסה שוב אוטומטית.',
  'errors.github.validation': 'GitHub החזיר נתונים בפורמט לא צפוי, והם לא נשמרו.',
  'errors.github.http': 'GitHub החזיר שגיאה (סטטוס {status}).',
  'errors.github.graphql': 'GitHub החזיר שגיאה. שום דבר לא השתנה, והרענון ינסה שוב מאוחר יותר.',
};
