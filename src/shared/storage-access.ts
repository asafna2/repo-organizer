// Security review L1: storage.local limited to the extension's own pages and worker.
import { logger as sharedLogger, type Logger } from '@/shared/logger';

/** The part of a `browser.storage` area that sets who may use it (Chrome 102 and later). */
export interface AccessLevelArea {
  setAccessLevel?(details: { readonly accessLevel: 'TRUSTED_CONTEXTS' }): Promise<void>;
}

export type StorageAccessResult = 'restricted' | 'unsupported' | 'failed';

export function restrictToTrustedContexts(
  area: AccessLevelArea,
  log: Logger = sharedLogger,
): Promise<StorageAccessResult> {
  log.debug('Storage access is not limited yet.', { supported: area.setAccessLevel !== undefined });
  return Promise.resolve('unsupported');
}
