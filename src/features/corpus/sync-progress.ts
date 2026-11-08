// Sync progress for the dashboard (PRD 3.2, 3.4): the background writes `sync.progress` in
// storage.local, and pages follow it through storage.onChanged. It survives a restart of the
// service worker. Every read goes through Zod; a damaged value reads as no progress. A failed
// write is logged and never breaks the sync.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { logger as sharedLogger, type Logger } from '@/shared/logger';

export const SYNC_PROGRESS_KEY = 'sync.progress';

const isoDateTime = z.iso.datetime();

export const syncProgressSchema = z
  .strictObject({
    /** `running` while a sync runs; `idle` after it completed or was cancelled; `error` after a failure. */
    phase: z.enum(['running', 'idle', 'error']),
    /** What was asked for: `resume` continues an unfinished full run. */
    kind: z.enum(['full', 'incremental', 'resume']),
    /** The source of the last written page; null before the first page. */
    source: z.enum(['starred', 'owned']).nullable(),
    /** Pages and repositories written for `source` by this sync so far. */
    pages: z.number().int().nonnegative(),
    items: z.number().int().nonnegative(),
    startedAt: isoDateTime,
    updatedAt: isoDateTime,
    /** The i18n key of the failure, when `phase` is `error`. */
    error: z.string().max(100).nullable(),
    /** When the background tries again by itself; null when it waits for a schedule or the user. */
    retryAt: isoDateTime.nullable(),
  })
  .readonly();

export type SyncProgress = z.output<typeof syncProgressSchema>;

/** The part of `browser.storage.local` the progress channel uses. */
export interface ProgressStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface ProgressReporter {
  /** Validates and writes the progress; never throws. */
  readonly report: (progress: SyncProgress) => Promise<void>;
  /** The last published progress, or null. */
  readonly read: () => Promise<SyncProgress | null>;
}

export function createProgressReporter(
  storage: ProgressStorage = browser.storage.local,
  log: Logger = sharedLogger,
): ProgressReporter {
  return {
    read: () => readSyncProgress(storage, log),
    report: async (progress) => {
      const valid = syncProgressSchema.safeParse(progress);
      if (!valid.success) {
        log.error('Refused to publish an invalid sync progress.', { key: SYNC_PROGRESS_KEY });
        return;
      }
      try {
        await storage.set({ [SYNC_PROGRESS_KEY]: valid.data });
      } catch {
        log.warn('Could not publish the sync progress.', { key: SYNC_PROGRESS_KEY });
      }
    },
  };
}

function parseProgress(raw: unknown, log: Logger): SyncProgress | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const parsed = syncProgressSchema.safeParse(raw);
  if (!parsed.success) {
    log.warn('The stored sync progress was damaged and was ignored.', { key: SYNC_PROGRESS_KEY });
    return null;
  }
  return parsed.data;
}

/** The last published progress, or null. */
export async function readSyncProgress(
  storage: ProgressStorage = browser.storage.local,
  log: Logger = sharedLogger,
): Promise<SyncProgress | null> {
  return parseProgress((await storage.get(SYNC_PROGRESS_KEY))[SYNC_PROGRESS_KEY], log);
}

/** Calls `onChange` with every new value of `sync.progress`; returns a function that stops. */
export function watchSyncProgress(
  onChange: (progress: SyncProgress | null) => void,
  log: Logger = sharedLogger,
): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
    const change = changes[SYNC_PROGRESS_KEY];
    if (area === 'local' && change !== undefined) {
      onChange(parseProgress(change.newValue, log));
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}
