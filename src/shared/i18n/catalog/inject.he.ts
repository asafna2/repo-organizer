// The Hebrew messages of inject.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { injectEn } from './inject.en';

export const injectHe: CatalogShape<typeof injectEn> = {
  'errors.inject.otherPage': 'הבקשה הזו לא מתייחסת לריפו שבדף.',
  'errors.inject.notInLibrary': 'הריפו הזה עוד לא בספרייה שלך. יש לשמור אותו קודם.',
  'errors.inject.useDashboard': 'כדי למחוק את זה, צריך לפתוח את הריפו בלוח.',
  'errors.inject.busy':
    'יותר מדי שינויים מ-github.com בדקה אחת. אפשר לחכות רגע, או לעשות אותם בלוח.',
  'errors.inject.hiddenHost':
    'Repo Organizer לא יכול לעשות את זה כאן: הדף הזה משנה את האופן שבו Repo Organizer מוצג. אפשר לעשות את זה בלוח.',
};
