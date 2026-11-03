// D21, T6.08: the undo history at `#/history`. It lists the entries of the undo log (the last 20
// actions of the past 7 days), newest first: what each action did and when, and its `inspect`
// report: how many of its changes an undo would put back now, and how many were edited since and
// stay as they are. Undo writes the inverse (undo-log.ts); an unstar entry stars the repositories
// again on GitHub through the run dialog (undoUnstar). The list is read again after every undo.
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { LibraryServicesProvider, STORED_GITHUB } from '@/features/dashboard-ui/library-services';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { SECONDARY } from '@/features/folders/folder-ui';
import { getDb } from '@/shared/db/db';
import type { UndoEntry } from '@/shared/db/undo-types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { logger } from '@/shared/logger';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { useBulkServices } from './bulk-services';
import { useBulkRuns, WithBulkRuns } from './BulkRunProvider';
import { undoLabelText } from './plan-text';
import { createUndoLog, type UndoReport } from './undo-log';
import { UndoStatus, type BulkOutcome } from './UndoStatus';

export interface UndoHistoryRouteProps {
  /** `auth.profile.canWriteStars`: the undo of an unstar stars again on GitHub. */
  readonly canWriteStars: boolean;
  readonly now: number;
}

interface Row {
  readonly entry: UndoEntry;
  readonly report: UndoReport | null;
  readonly error: MessageKey | null;
}

/** The entries with their reports; null until the first read. Read again after each outcome. */
function useHistoryRows(outcome: BulkOutcome | null) {
  const { db, deps } = useBulkServices();
  const [rows, setRows] = useState<readonly Row[] | null>(null);
  useEffect(() => {
    let live = true;
    const log = createUndoLog(db, deps);
    const read = async (): Promise<readonly Row[]> => {
      const entries = await log.list();
      return Promise.all(
        entries.map(async (entry) => {
          const inspected = await log.inspect(entry.id);
          return inspected.success
            ? { entry, report: inspected.data, error: null }
            : { entry, report: null, error: inspected.error.messageKey };
        }),
      );
    };
    void read()
      .catch((): readonly Row[] => {
        logger.warn('The undo history could not be read.');
        return [];
      })
      .then((next) => {
        if (live) {
          setRows(next);
        }
      });
    return () => {
      live = false;
    };
  }, [db, deps, outcome]);
  return rows;
}

function ReportLines({ report }: { readonly report: UndoReport }): ReactElement {
  const { t } = useT();
  return (
    <>
      {report.needsGitHub ? <span className="text-sm">{t('history.github')}</span> : null}
      <span className="text-sm">
        {report.undoable === 0
          ? t('history.none')
          : t('history.undoable', { count: report.undoable })}
      </span>
      {report.stale.length === 0 ? null : (
        <span className="text-sm text-ink2">
          {t('bulk.undone.stale', { count: report.stale.length })}
        </span>
      )}
    </>
  );
}

function HistoryRow(props: {
  readonly row: Row;
  readonly now: number;
  /** An undo is running: every Undo waits for it (review L2). */
  readonly busy: boolean;
  readonly onUndo: (entry: UndoEntry) => void;
}): ReactElement {
  const { t, locale } = useT();
  const { entry, report, error } = props.row;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
      <span className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
        <span dir="auto" className="font-bold">
          {undoLabelText(entry.label, t)}
        </span>
        <span className="text-sm text-ink2">
          {formatRelativeTime(entry.createdAt, props.now, locale)}
        </span>
        {report === null ? null : <ReportLines report={report} />}
        {error === null ? null : <span className="text-sm text-danger">{t(error)}</span>}
      </span>
      <button
        type="button"
        disabled={props.busy || report === null || report.undoable === 0}
        onClick={() => {
          props.onUndo(entry);
        }}
        className={`${SECONDARY} disabled:cursor-default disabled:opacity-60`}
      >
        {t('bulk.undo')}
      </button>
    </li>
  );
}

function UndoHistoryPage({ now }: { readonly now: number }): ReactElement {
  const { t } = useT();
  // The page's runs and status (review H1): a run started here outlives a route change.
  const runs = useBulkRuns();
  const rows = useHistoryRows(runs.status);
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-7 py-10">
      <h1 className="font-display text-[44px] leading-[1.05]">{t('history.title')}</h1>
      <p className="max-w-[64ch] text-ink2">{t('history.body')}</p>
      <UndoStatus outcome={runs.status} onUndo={runs.undo} />
      {rows !== null && rows.length === 0 ? <p>{t('history.empty')}</p> : null}
      {rows === null || rows.length === 0 ? null : (
        <ul aria-label={t('history.list')} className="flex flex-col border-t border-line">
          {rows.map((row) => (
            <HistoryRow
              key={row.entry.id}
              {...{ row, now, busy }}
              onUndo={(entry) => {
                setBusy(true);
                void runs.undo(entry.id, entry.label).finally(() => {
                  setBusy(false);
                });
              }}
            />
          ))}
        </ul>
      )}
      <a href="#/" className="self-start font-bold underline underline-offset-4">
        {t('history.back')}
      </a>
    </main>
  );
}

/** The history with the page's services: the undo of an unstar needs the token's permission. */
export function UndoHistoryRoute({ canWriteStars, now }: UndoHistoryRouteProps): ReactElement {
  const stores = useMemo(() => createUserStores(getDb()), []);
  const services = useMemo(
    () => ({ stores, vocabulary: [], canWriteStars, github: STORED_GITHUB }),
    [stores, canWriteStars],
  );
  return (
    <LibraryServicesProvider value={services}>
      <WithBulkRuns>
        <UndoHistoryPage now={now} />
      </WithBulkRuns>
    </LibraryServicesProvider>
  );
}
