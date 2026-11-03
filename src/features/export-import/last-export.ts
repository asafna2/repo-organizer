// `backup.lastExportAt` in storage.local (PRD 3.4): when the user last downloaded an export file.
import type { IsoDateTime } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';

export const LAST_EXPORT_KEY = 'backup.lastExportAt';
/** The reminder shows when the last export is older than this (Phase 3, step 7). */
export const EXPORT_REMINDER_DAYS = 14;

export interface LastExportStorage {
  readonly get: (key: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface LastExportOptions {
  readonly storage?: LastExportStorage;
  readonly logger?: Logger;
}

export function loadLastExport(options: LastExportOptions = {}): Promise<IsoDateTime | null> {
  throw new Error(`not implemented: ${typeof options}`);
}

export function saveLastExport(
  at: IsoDateTime,
  options: LastExportOptions = {},
): Promise<Result<void, MessageKey>> {
  throw new Error(`not implemented: ${at} ${typeof options}`);
}

export function watchLastExport(onChange: (at: IsoDateTime | null) => void): () => void {
  throw new Error(`not implemented: ${typeof onChange}`);
}

/** Whether to remind: never exported, or the last export is 14 days old or more. */
export function exportReminderDue(lastExportAt: IsoDateTime | null, now: number): boolean {
  throw new Error(`not implemented: ${String(lastExportAt)} ${String(now)}`);
}
