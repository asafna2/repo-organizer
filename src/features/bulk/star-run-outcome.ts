// What the status says after a run on GitHub (Phase 6 UI review M1). A run that went through as
// asked gets the usual status: an unstar names what it did and offers Undo, an undo says what came
// back, and an unstar that found nothing still starred says nothing changed. Any other run (one
// that stopped, was cancelled, failed for some repositories or could not record a change) counts
// what changed on GitHub and says the rest, and keeps Undo while its entry is still there: an
// undo that stopped can go on from where it stopped. The status is the last thing a screen reader
// hears of a run, so it never says "nothing changed" when a write went through.
import type { UndoEntry } from '@/shared/db/undo-types';
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';
import type { ActionFailure } from '@/features/saved/star-repo';
import { formatClockTime } from '@/shared/time/clock-time';
import type { BulkOutcome, OutcomeLine, UndoRef } from './UndoStatus';
import type { RestarReport, UnstarReport } from './unstar-runner';
import type { StarRunResult } from './use-star-run';

export interface RunOutcomeContext {
  readonly t: Translate;
  readonly locale: Locale;
  /** The run's undo entry as it is now; null when there is none (anymore). */
  readonly entry: UndoEntry | null;
}

type Report = UnstarReport | RestarReport;

function line(text: string, danger = false): OutcomeLine {
  return { text, danger };
}

function undoOf(entry: UndoEntry | null): UndoRef | null {
  return entry === null ? null : { entryId: entry.id, label: entry.label };
}

/** The run went through as asked: nothing failed, stopped, was cancelled or left unrecorded. */
function wentThrough(report: Report): boolean {
  return (
    report.unrecorded.length === 0 &&
    report.failed.length === 0 &&
    report.notAttempted.length === 0 &&
    report.stoppedBy === null &&
    !report.cancelled
  );
}

function stopLine(stoppedBy: ActionFailure, { t, locale }: RunOutcomeContext): OutcomeLine {
  const time =
    stoppedBy.retryAt === undefined ? {} : { time: formatClockTime(stoppedBy.retryAt, locale) };
  const reason = t(stoppedBy.messageKey, { ...stoppedBy.params, ...time });
  return line(t('bulk.report.stopped', { reason }), true);
}

/** What else the status says of a run: failures, what was not tried, the cancel, the stop. */
function restLines(report: Report, context: RunOutcomeContext): readonly OutcomeLine[] {
  const { t } = context;
  const failed = report.failed.length;
  const skipped = report.notAttempted.length;
  return [
    ...(failed === 0 ? [] : [line(t('bulk.ran.failed', { count: failed }), true)]),
    ...(skipped === 0 ? [] : [line(t('bulk.report.notAttempted', { count: skipped }))]),
    ...(report.cancelled ? [line(t('bulk.report.cancelled'))] : []),
    ...(report.stoppedBy === null ? [] : [stopLine(report.stoppedBy, context)]),
  ];
}

function unstarOutcome(report: UnstarReport, context: RunOutcomeContext): BulkOutcome {
  const { t } = context;
  if (wentThrough(report)) {
    return report.entryId === null
      ? { kind: 'nothing' }
      : {
          kind: 'applied',
          entryId: report.entryId,
          label: { action: 'unstar', count: report.done.length, name: null, target: null },
        };
  }
  const unrecorded = report.unrecorded.length;
  const changed = report.done.length + unrecorded;
  const total =
    changed + report.notStarred.length + report.failed.length + report.notAttempted.length;
  const lines = [
    line(
      changed === 0
        ? t('bulk.ran.noneUnstarred')
        : t('bulk.ran.unstarred', { count: changed, total }),
    ),
    ...(unrecorded === 0 ? [] : [line(t('bulk.ran.unrecorded', { count: unrecorded }), true)]),
    ...restLines(report, context),
  ];
  return { kind: 'ran', lines, undo: report.entryId === null ? null : undoOf(context.entry) };
}

function restarOutcome(report: RestarReport, context: RunOutcomeContext): BulkOutcome {
  const { t } = context;
  if (wentThrough(report)) {
    return { kind: 'undone', restored: report.restarred.length, stale: report.stale.length };
  }
  const unrecorded = report.unrecorded.length;
  const changed = report.restarred.length + unrecorded;
  const total = changed + report.stale.length + report.failed.length + report.notAttempted.length;
  const stale = report.stale.length;
  const lines = [
    line(
      changed === 0
        ? t('bulk.ran.noneRestarred')
        : t('bulk.ran.restarred', { count: changed, total }),
    ),
    ...(unrecorded === 0 ? [] : [line(t('bulk.ran.restarUnrecorded', { count: unrecorded }))]),
    ...(stale === 0 ? [] : [line(t('bulk.report.stale', { count: stale }))]),
    ...restLines(report, context),
  ];
  return { kind: 'ran', lines, undo: undoOf(context.entry) };
}

/** What the status says after a run on GitHub; see the file comment. */
export function outcomeOfRun(result: StarRunResult, context: RunOutcomeContext): BulkOutcome {
  if (!result.success) {
    const message = context.t(result.error.messageKey);
    // A refused undo leaves its entry: Undo stays, to try again (review M1).
    return context.entry === null
      ? { kind: 'error', message }
      : { kind: 'ran', lines: [line(message, true)], undo: undoOf(context.entry) };
  }
  return 'done' in result.data
    ? unstarOutcome(result.data, context)
    : restarOutcome(result.data, context);
}
