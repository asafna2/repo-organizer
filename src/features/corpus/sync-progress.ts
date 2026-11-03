import type { Logger } from '@/shared/logger';

export const SYNC_PROGRESS_KEY = 'sync.progress';

export interface SyncProgress {
  readonly phase: 'running' | 'idle' | 'error';
  readonly kind: 'full' | 'incremental' | 'resume';
  readonly source: 'starred' | 'owned' | null;
  readonly pages: number;
  readonly items: number;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly error: string | null;
  readonly retryAt: string | null;
}

export interface ProgressStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface ProgressReporter {
  readonly report: (progress: SyncProgress) => Promise<void>;
}

export function createProgressReporter(storage?: ProgressStorage, log?: Logger): ProgressReporter {
  throw new Error(`not implemented: ${typeof storage} ${typeof log}`);
}

export function readSyncProgress(
  storage?: ProgressStorage,
  log?: Logger,
): Promise<SyncProgress | null> {
  throw new Error(`not implemented: ${typeof storage} ${typeof log}`);
}

export function watchSyncProgress(onChange: (progress: SyncProgress | null) => void): () => void {
  throw new Error(`not implemented: ${typeof onChange}`);
}
