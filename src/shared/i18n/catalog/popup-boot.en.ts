// Review P-M1 (2026-11-12): the one message the popup's first, small script may show, when the
// popup's main part (which brings every other message) does not load. Kept in a module of its own
// so that script stays small.
import type { MessageCatalog } from '../types';

export const popupBootEn = {
  'popup.loadFailed': 'This window could not load. Close it and open it again.',
} as const satisfies MessageCatalog;
