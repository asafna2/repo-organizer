// `backup.lastExportAt` in storage.local (PRD 3.4): when the user last downloaded an export file.
// The export does not write it (export.ts); the UI does, after the download, and the library's
// reminder reads it (Phase 3, step 7). A stored value passes Zod: a bad one counts as no export
// and is logged by key only. Watching it hides the reminder on every page once an export happens.
import { browser } from 'wxt/browser';
import type { IsoDateTime } from '@/shared/db/types';
import { isoDateTimeSchema } from '@/shared/db/user-schema';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';

export const LAST_EXPORT_KEY = 'backup.lastExportAt';
/** The reminder shows when the last export is older than this (Phase 3, step 7). */
export const EXPORT_REMINDER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface LastExportStorage {
  readonly get: (key: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface LastExportOptions {
  readonly storage?: LastExportStorage;
  readonly logger?: Logger;
}

type StorageChanges = Record<string, { newValue?: unknown }>;

function parseStored(raw: unknown, log: Logger): IsoDateTime | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const parsed = isoDateTimeSchema.safeParse(raw);
  if (!parsed.success) {
    log.warn('The stored export time was invalid; it counts as no export.', {
      key: LAST_EXPORT_KEY,
    });
    return null;
  }
  return parsed.data;
}

export async function loadLastExport(options: LastExportOptions = {}): Promise<IsoDateTime | null> {
  const storage = options.storage ?? browser.storage.local;
  const log = options.logger ?? sharedLogger;
  try {
    return parseStored((await storage.get(LAST_EXPORT_KEY))[LAST_EXPORT_KEY], log);
  } catch {
    log.warn('The export time could not be read.', { key: LAST_EXPORT_KEY });
    return null;
  }
}

export async function saveLastExport(
  at: IsoDateTime,
  options: LastExportOptions = {},
): Promise<Result<void, MessageKey>> {
  const storage = options.storage ?? browser.storage.local;
  try {
    await storage.set({ [LAST_EXPORT_KEY]: isoDateTimeSchema.parse(at) });
    return ok(undefined);
  } catch {
    (options.logger ?? sharedLogger).warn('The export time could not be saved.', {
      key: LAST_EXPORT_KEY,
    });
    return err('errors.export.storage');
  }
}

export function watchLastExport(onChange: (at: IsoDateTime | null) => void): () => void {
  const listener = (changes: StorageChanges, area: string): void => {
    const change = changes[LAST_EXPORT_KEY];
    if (area === 'local' && change !== undefined) {
      onChange(parseStored(change.newValue, sharedLogger));
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}

/** Whether to remind: never exported, or the last export is 14 days old or more. */
export function exportReminderDue(lastExportAt: IsoDateTime | null, now: number): boolean {
  return lastExportAt === null || now - Date.parse(lastExportAt) >= EXPORT_REMINDER_DAYS * DAY_MS;
}
