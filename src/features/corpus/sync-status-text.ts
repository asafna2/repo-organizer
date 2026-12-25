// The one line of text the header shows about the corpus sync: the progress of a running sync,
// a failure and when it tries again, when the last sync finished, or that none has run yet.
import { en, type MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';
import { formatClockTime } from '@/shared/time/clock-time';
import { formatRelativeTime } from '@/shared/time/relative-time';
import type { SyncProgress } from './sync-progress';
import type { SyncStatusData } from './use-sync-status';

export interface StatusTextInput {
  readonly progress: SyncProgress | null;
  readonly status: SyncStatusData | null;
  readonly error: MessageKey | null;
  readonly now: number;
  readonly t: Translate;
  readonly locale: Locale;
}

function isMessageKey(value: string): value is MessageKey {
  return Object.hasOwn(en, value);
}

/** An error key from storage, shown safely: unknown keys and status-less HTTP errors are generic. */
function errorText(key: string, retryAt: string | null, input: StatusTextInput): string {
  const known = isMessageKey(key) && key !== 'errors.github.http' ? key : 'errors.messaging.failed';
  const time = retryAt === null ? '' : formatClockTime(retryAt, input.locale);
  const message = input.t(known, { time });
  const when = retryAt === null ? null : formatRelativeTime(retryAt, input.now, input.locale);
  return when === null ? message : `${message} ${input.t('sync.retry', { when })}`;
}

function latest(dates: readonly (string | null | undefined)[]): string | null {
  const times = dates.flatMap((date) => (typeof date === 'string' ? [date] : []));
  return times.reduce<string | null>(
    (newest, date) => (newest === null || Date.parse(date) > Date.parse(newest) ? date : newest),
    null,
  );
}

function runningText(progress: SyncProgress, t: Translate): string {
  if (progress.source === null) {
    return t('sync.starting');
  }
  const key = progress.source === 'starred' ? 'sync.running.starred' : 'sync.running.owned';
  return t(key, { count: progress.items });
}

/**
 * Review C: whether the sync's last word is a failure, from the inputs of the line: a refused
 * start or stop, a run that failed (its progress), or a source whose last run failed (its stored
 * state keeps the error until the next run starts). The new look's dot turns vermilion on it.
 */
export function syncFailed(input: Pick<StatusTextInput, 'progress' | 'status' | 'error'>): boolean {
  const { progress, status, error } = input;
  const stored = [status?.starred.lastError, status?.owned.lastError];
  return (
    error !== null ||
    progress?.phase === 'error' ||
    stored.some((failure) => failure !== null && failure !== undefined)
  );
}

export function syncStatusText(input: StatusTextInput): string {
  const { progress, status, error, now, t, locale } = input;
  if (error !== null) {
    return t(error);
  }
  if (progress?.phase === 'running') {
    return runningText(progress, t);
  }
  if (progress?.phase === 'error' && progress.error !== null) {
    return errorText(progress.error, progress.retryAt, input);
  }
  // Only a success dates the sync: `idle` also follows a stop halfway (review M5).
  const last = latest([status?.starred.lastSuccessAt, status?.owned.lastSuccessAt]);
  const when = last === null ? null : formatRelativeTime(last, now, locale);
  if (when !== null) {
    return t('sync.done', { when });
  }
  const failure = status?.starred.lastError ?? status?.owned.lastError ?? null;
  if (failure !== null) {
    return errorText(failure.message, null, input);
  }
  return status?.running === true ? t('sync.starting') : t('sync.never');
}
