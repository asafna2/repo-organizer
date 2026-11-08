// T4.15, PRD 3.4: `ui.collapsedFolders` in storage.local holds the folders that are closed in the
// sidebar tree. It is UI state of this device: it never goes into the export or the Gist, which
// read IndexedDB only. A stored value passes Zod: a bad one counts as nothing collapsed and is
// logged by key only. Watching it keeps every open dashboard page in step.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';

export const COLLAPSED_FOLDERS_KEY = 'ui.collapsedFolders';
/** At most this many ids are kept; the newest win (hundreds of folders at most, PRD 3.4). */
export const COLLAPSED_FOLDERS_MAX = 1000;

export interface CollapsedFoldersStorage {
  readonly get: (key: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface CollapsedFoldersOptions {
  readonly storage?: CollapsedFoldersStorage;
  readonly logger?: Logger;
}

type StorageChanges = Record<string, { newValue?: unknown }>;

// A folder id as the stores make it (crypto.randomUUID) or an import brings it.
const folderIdSchema = z.string().regex(/^[\w-]{1,64}$/u);
const storedSchema = z.array(folderIdSchema).max(COLLAPSED_FOLDERS_MAX).readonly();

function parseStored(raw: unknown, log: Logger): readonly string[] {
  if (raw === undefined || raw === null) {
    return [];
  }
  const parsed = storedSchema.safeParse(raw);
  if (!parsed.success) {
    log.warn('The stored collapsed folders were invalid; no folder counts as collapsed.', {
      key: COLLAPSED_FOLDERS_KEY,
    });
    return [];
  }
  return parsed.data;
}

export async function loadCollapsedFolders(
  options: CollapsedFoldersOptions = {},
): Promise<readonly string[]> {
  const storage = options.storage ?? browser.storage.local;
  const log = options.logger ?? sharedLogger;
  try {
    return parseStored((await storage.get(COLLAPSED_FOLDERS_KEY))[COLLAPSED_FOLDERS_KEY], log);
  } catch {
    log.warn('The collapsed folders could not be read.', { key: COLLAPSED_FOLDERS_KEY });
    return [];
  }
}

/** Stores the valid ids, each once, at most the newest COLLAPSED_FOLDERS_MAX of them. */
export async function saveCollapsedFolders(
  ids: readonly string[],
  options: CollapsedFoldersOptions = {},
): Promise<Result<void, MessageKey>> {
  const storage = options.storage ?? browser.storage.local;
  const valid = [...new Set(ids)].filter((id) => folderIdSchema.safeParse(id).success);
  try {
    await storage.set({ [COLLAPSED_FOLDERS_KEY]: valid.slice(-COLLAPSED_FOLDERS_MAX) });
    return ok(undefined);
  } catch {
    (options.logger ?? sharedLogger).warn('The collapsed folders could not be saved.', {
      key: COLLAPSED_FOLDERS_KEY,
    });
    return err('errors.folders.collapsedStorage');
  }
}

export function watchCollapsedFolders(onChange: (ids: readonly string[]) => void): () => void {
  const listener = (changes: StorageChanges, area: string): void => {
    const change = changes[COLLAPSED_FOLDERS_KEY];
    if (area === 'local' && change !== undefined) {
      onChange(parseStored(change.newValue, sharedLogger));
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}
