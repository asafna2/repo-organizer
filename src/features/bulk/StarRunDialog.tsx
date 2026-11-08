// T6.13 (UI), T6.08: the run of an unstar on GitHub, or of its undo (starring again), in the
// shared dialog. While it runs: how far it is (both count, once the number is known) and Cancel,
// which stops before the next repository (the runner's abort signal); Escape cancels too. When it
// ends: what it did, what changed on GitHub but could not be recorded in this browser, what was no
// longer starred or changed since, what failed and why, what was not tried, and why it stopped.
import type { ReactElement } from 'react';
import { PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { formatClockTime } from '@/shared/time/clock-time';
import { Dialog } from '@/shared/ui/Dialog';
import type { RepoFailure } from './star-write';
import { UnrecordedRepos } from './UnrecordedRepos';
import type { StarRunMode, StarRunResult, StarRunState, StarRunner } from './use-star-run';

/** Recording what a run changed on GitHub but not here (review M2). */
export interface RecordControl {
  readonly onRecord: () => void;
  readonly recording: boolean;
  /** Why the last record failed, translated; null when it did not. */
  readonly error: string | null;
}

export interface StarRunReportProps {
  readonly mode: StarRunMode;
  readonly result: StarRunResult;
  readonly nameOf: (repoId: number) => string;
  /** An unstar kept them saved in the extension (D49). */
  readonly keepSaved?: boolean;
  /** Records what changed on GitHub but not here (review M2). */
  readonly onRecord?: () => void;
  readonly recording?: boolean;
  readonly recordError?: string | null;
}

function Failures({ failed }: { readonly failed: readonly RepoFailure[] }) {
  const { t, locale } = useT();
  const reason = ({ failure }: RepoFailure): string => {
    const time =
      failure.retryAt === undefined ? {} : { time: formatClockTime(failure.retryAt, locale) };
    return t(failure.messageKey, { ...failure.params, ...time });
  };
  return failed.length === 0 ? null : (
    <>
      <p className="font-bold text-danger">{t('bulk.report.failed', { count: failed.length })}</p>
      <ul className="flex flex-col gap-0.5 text-sm">
        {failed.map((item) => (
          <li key={item.repoId}>
            {t('bulk.report.failure', { name: item.fullName, reason: reason(item) })}
          </li>
        ))}
      </ul>
    </>
  );
}

function Count({ messageKey, count }: { readonly messageKey: MessageKey; readonly count: number }) {
  const { t } = useT();
  return count === 0 ? null : <p>{t(messageKey, { count })}</p>;
}

export function StarRunReport(props: StarRunReportProps): ReactElement {
  const { result, nameOf, mode, keepSaved = true } = props;
  const { t, locale } = useT();
  if (!result.success) {
    return (
      <p role="alert" className="font-bold text-danger">
        {t(result.error.messageKey)}
      </p>
    );
  }
  const report = result.data;
  const { stoppedBy } = report;
  const time =
    stoppedBy?.retryAt === undefined ? {} : { time: formatClockTime(stoppedBy.retryAt, locale) };
  return (
    <div className="flex flex-col gap-2">
      {/* Review L9: the end of a run is announced. */}
      <p role="status" className="font-bold">
        {'done' in report
          ? t('bulk.report.done', { count: report.done.length })
          : t('bulk.report.restarred', { count: report.restarred.length })}
      </p>
      <UnrecordedRepos
        {...{ mode, keepSaved, nameOf }}
        ids={report.unrecorded}
        onRecord={props.onRecord}
        recording={props.recording === true}
        error={props.recordError ?? null}
      />
      {'notStarred' in report ? (
        <Count messageKey="bulk.report.notStarred" count={report.notStarred.length} />
      ) : (
        <Count messageKey="bulk.report.stale" count={report.stale.length} />
      )}
      <Failures failed={report.failed} />
      <Count messageKey="bulk.report.notAttempted" count={report.notAttempted.length} />
      {report.cancelled ? <p className="font-bold">{t('bulk.report.cancelled')}</p> : null}
      {stoppedBy === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {t('bulk.report.stopped', {
            reason: t(stoppedBy.messageKey, { ...stoppedBy.params, ...time }),
          })}
        </p>
      )}
    </div>
  );
}

export interface StarRunDialogProps {
  readonly runner: StarRunner;
  /** After the run ended and the dialog was closed. */
  readonly onClose: (mode: StarRunMode, result: StarRunResult) => void;
  /** The unstar keeps them saved in the extension (D49). */
  readonly keepSaved?: boolean;
  readonly record?: RecordControl;
}

function Running({
  state,
  onCancel,
}: {
  readonly state: Extract<StarRunState, { phase: 'running' }>;
  readonly onCancel: () => void;
}) {
  const { t, locale } = useT();
  const counted = state.total > 0;
  const { waitingUntil } = state;
  return (
    <>
      {counted ? (
        <p className="font-bold">
          {t('bulk.run.progress', { done: state.done, total: state.total })}
        </p>
      ) : null}
      <progress
        max={counted ? state.total : undefined}
        value={counted ? state.done : undefined}
        aria-label={t(`bulk.run.title.${state.mode}`)}
        className="h-2 w-full accent-ink"
      />
      {/* Code review M6: a long wait for the write budget says until when, instead of hanging. */}
      <p role="status" className="text-sm font-bold">
        {waitingUntil === null
          ? null
          : t('bulk.run.waiting', { time: formatClockTime(waitingUntil, locale) })}
      </p>
      <p className="text-sm text-ink2">{t('bulk.run.working')}</p>
      <button type="button" onClick={onCancel} className={`${SECONDARY} self-start`}>
        {t('bulk.cancel')}
      </button>
    </>
  );
}

export function StarRunDialog(props: StarRunDialogProps): ReactElement | null {
  const { runner, onClose, keepSaved = true, record } = props;
  const { t } = useT();
  const { state } = runner;
  if (state.phase === 'idle') {
    return null;
  }
  const close = (): void => {
    if (state.phase === 'running') {
      runner.cancel();
    } else {
      onClose(state.mode, state.result);
    }
  };
  return (
    <Dialog title={t(`bulk.run.title.${state.mode}`)} onClose={close}>
      {state.phase === 'running' ? (
        <Running state={state} onCancel={runner.cancel} />
      ) : (
        <>
          <StarRunReport
            mode={state.mode}
            result={state.result}
            nameOf={(id) => state.names.get(id) ?? ''}
            keepSaved={keepSaved}
            {...(record === undefined
              ? {}
              : {
                  onRecord: record.onRecord,
                  recording: record.recording,
                  recordError: record.error,
                })}
          />
          {/* The run's controls went away: the focus moves to Close. */}
          <button type="button" autoFocus onClick={close} className={`${PRIMARY} self-start`}>
            {t('bulk.run.close')}
          </button>
        </>
      )}
    </Dialog>
  );
}
