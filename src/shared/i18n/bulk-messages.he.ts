// Phase 6 UI: the Hebrew messages of bulk-messages.ts, with the same keys (see there).
import type { bulkMessages } from './bulk-messages';
import type { CatalogShape } from './types';

export const bulkMessagesHe: CatalogShape<typeof bulkMessages> = {
  'bulk.select.repo': 'בחירת {name}',
  'bulk.selectAll': 'בחירת כל המוצגים',
  'bulk.selected': {
    one: 'ריפו אחד נבחר',
    two: 'שני ריפוזיטוריז נבחרו',
    other: '{count} ריפוזיטוריז נבחרו',
  },
  'bulk.clear': 'ניקוי הבחירה',
  'bulk.bar.label': 'פעולות על הבחירה',
  'bulk.hint': 'כל פעולה מוצגת קודם בתצוגה מקדימה, ואפשר לבטל אותה אחר כך.',
  'bulk.keys': 'רווח בוחר את הריפו שבפוקוס, Shift ורווח בוחרים טווח, ו-Escape מנקה.',
};
