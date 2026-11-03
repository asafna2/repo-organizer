// T4.15, PRD 3.4: `ui.collapsedFolders` in storage.local.
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';

export const COLLAPSED_FOLDERS_KEY = 'ui.collapsedFolders';
export const COLLAPSED_FOLDERS_MAX = 1000;

export interface CollapsedFoldersStorage {
  readonly get: (key: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface CollapsedFoldersOptions {
  readonly storage?: CollapsedFoldersStorage;
  readonly logger?: Logger;
}

export function loadCollapsedFolders(
  options: CollapsedFoldersOptions = {},
): Promise<readonly string[]> {
  return Promise.reject(new Error(`not implemented: ${typeof options}`));
}

export function saveCollapsedFolders(
  ids: readonly string[],
  options: CollapsedFoldersOptions = {},
): Promise<Result<void, MessageKey>> {
  return Promise.reject(new Error(`not implemented: ${String(ids.length)} ${typeof options}`));
}

export function watchCollapsedFolders(onChange: (ids: readonly string[]) => void): () => void {
  throw new Error(`not implemented: ${typeof onChange}`);
}
