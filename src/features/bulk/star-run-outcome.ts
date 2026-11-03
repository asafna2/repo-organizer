// What the status says after a run on GitHub (Phase 6 UI review M1); placeholder.
import type { UndoEntry } from '@/shared/db/undo-types';
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';
import type { BulkOutcome } from './UndoStatus';
import type { StarRunResult } from './use-star-run';

export interface RunOutcomeContext {
  readonly t: Translate;
  readonly locale: Locale;
  /** The run's undo entry as it is now; null when there is none (anymore). */
  readonly entry: UndoEntry | null;
}

export function outcomeOfRun(result: StarRunResult, { t }: RunOutcomeContext): BulkOutcome {
  if (!result.success) {
    return { kind: 'error', message: t(result.error.messageKey) };
  }
  const report = result.data;
  if (!('done' in report)) {
    return { kind: 'undone', restored: report.restarred.length, stale: report.stale.length };
  }
  return report.entryId === null
    ? { kind: 'nothing' }
    : {
        kind: 'applied',
        entryId: report.entryId,
        label: { action: 'unstar', count: report.done.length, name: null, target: null },
      };
}
