// Security review L1: content scripts can read and write storage.local by default (A15), so a
// compromised github.com renderer could delete or change the token, the profile, the settings
// or the write throttle kept there. At every worker start the background limits storage.local
// to trusted contexts: the extension's own pages and worker. The content script reads no storage
// itself (an import-closure test keeps it that way), so this breaks nothing. Browsers without
// `setAccessLevel` (Firefox, older Chrome) keep the default, which is logged; the token stays
// obfuscated with its key in IndexedDB either way (PRD 3.10).
import { logger as sharedLogger, type Logger } from '@/shared/logger';

/** The part of a `browser.storage` area that sets who may use it (Chrome 102 and later). */
export interface AccessLevelArea {
  setAccessLevel?(details: { readonly accessLevel: 'TRUSTED_CONTEXTS' }): Promise<void>;
}

export type StorageAccessResult = 'restricted' | 'unsupported' | 'failed';

/** Limits `area` to trusted contexts where the browser can; never throws. */
export async function restrictToTrustedContexts(
  area: AccessLevelArea,
  log: Logger = sharedLogger,
): Promise<StorageAccessResult> {
  if (typeof area.setAccessLevel !== 'function') {
    log.info('This browser cannot keep storage.local from content scripts.');
    return 'unsupported';
  }
  try {
    await area.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    return 'restricted';
  } catch {
    log.warn('storage.local could not be limited to trusted contexts.');
    return 'failed';
  }
}
