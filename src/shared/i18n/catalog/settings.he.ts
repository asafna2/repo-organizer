// The Hebrew messages of settings.en.ts, with the same keys (the type enforces them).
import type { CatalogShape } from '../types';
import type { settingsEn } from './settings.en';

export const settingsHe: CatalogShape<typeof settingsEn> = {
  'errors.settings.invalid': 'ההגדרה הזו לא זמינה.',
  'errors.settings.storage': 'לא הצלחנו לשמור את ההגדרה בדפדפן הזה. כדאי לנסות שוב.',
  'settings.title': 'הגדרות',
  'settings.appearance': 'מראה',
  'settings.listMode': 'תצוגת הלוח',
  'settings.language': 'שפה',
  'settings.language.he': 'עברית',
  'settings.language.en': 'English',
  'settings.account': 'חשבון GitHub',
  'settings.account.connected': 'מחובר בתור {login}',
  'settings.account.private': 'ריפוזיטוריז פרטיים: נקראים',
  'settings.account.publicOnly': 'ריפוזיטוריז פרטיים: לא חזר אף אחד',
  'settings.account.none': 'לא מחובר טוקן.',
  'settings.account.connect': 'חיבור טוקן',
  'settings.account.replace': 'החלפת הטוקן',
  'settings.account.disconnect': 'ניתוק ושכחת הטוקן',
  'settings.account.disconnected': 'הטוקן נמחק מהדפדפן. הריפוזיטוריז נשארים.',
  'settings.openDashboard': 'פתיחת הלוח',
  'settings.account.disconnectFailed': 'לא ניתן היה למחוק את הטוקן מהדפדפן. אפשר לנסות שוב.',
};
