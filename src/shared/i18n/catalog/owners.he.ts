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
};
