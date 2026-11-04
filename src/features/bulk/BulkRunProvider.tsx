// Phase 6 UI review H1: the runs on GitHub of the dashboard page (a bulk unstar, and the undo of an
// unstar entry), and the status of the last bulk action, hosted ONCE at the page's shell. The run
// and its dialog (progress, Cancel, the report) stay on screen across route changes: a reminder
// click that moves the tab to `#/due`, Back, the settings or the history. The status after an
// action stays too, so it is there when the library or a folder comes back. When the shell itself
// goes away, the run stops before the next repository (use-star-run.ts), and the runner frees
// the `bulk-stars` lock. The undo of a local entry goes straight to the undo log. A lone part
// (a test) without the page's provider gets its own on the library services (WithBulkRuns).
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  STORED_GITHUB,
  useLibraryServices,
  type GitHubAccess,
} from '@/features/dashboard-ui/library-services';
import { uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { UndoEntry, UndoLabel } from '@/shared/db/undo-types';
import { useT } from '@/shared/i18n/use-t';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import { namesOf, restarNames, undoLocal } from './bulk-runs';
import type { BulkPlan } from './bulk-types';
import { outcomeOfRun } from './star-run-outcome';
import { StarRunDialog } from './StarRunDialog';
import type { BulkOutcome } from './UndoStatus';
import { recordUnrecorded } from './unstar-retry';
import { runUnstar, undoUnstar, type UnstarDeps } from './unstar-runner';
import { useStarRun, type StarRunMode, type StarRunResult, type StarRunner } from './use-star-run';

export interface BulkRunProviderProps {
  /** The page's database; getDb() by default. */
  readonly db?: RepoOrganizerDb;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars: boolean;
  /** The write client of the stored token, and the write bucket with its wait for a slot. */
  readonly github?: GitHubAccess;
  readonly children: ReactNode;
}

export interface BulkRuns {
  /** What the last bulk action did, for the status; null before any. */
  readonly status: BulkOutcome | null;
  readonly setStatus: (outcome: BulkOutcome | null) => void;
  /** Runs a confirmed unstar plan on GitHub. */
  readonly unstar: (plan: BulkPlan) => void;
  /** Undoes an entry: an unstar stars again on GitHub, a local entry goes to the undo log. */
  readonly undo: (entryId: string, label: UndoLabel) => Promise<void>;
}

const BulkRunsContext = createContext<BulkRuns | null>(null);

interface Services extends Pick<UnstarDeps, 'client' | 'canWriteStars' | 'wait' | 'throttle'> {
  readonly db: RepoOrganizerDb;
  readonly meta: SyncMetaSource;
}

function useServices(props: BulkRunProviderProps): Services {
  const db = props.db ?? getDb();
  const { write, wait, throttle } = props.github ?? STORED_GITHUB;
  const { canWriteStars } = props;
  return useMemo(
    () => ({ db, meta: uiSyncMeta(db), client: write, canWriteStars, wait, throttle }),
    [db, write, canWriteStars, wait, throttle],
  );
}

/** The undo entry as it is now; null when it is gone or cannot be read. */
async function entryNow(db: RepoOrganizerDb, entryId: string | null): Promise<UndoEntry | null> {
  try {
    return entryId === null ? null : ((await db.undoLog.get(entryId)) ?? null);
  } catch {
    return null;
  }
}

/** The entry of an unstar run: the one its report names. */
function unstarEntryId(result: StarRunResult): string | null {
  return result.success && 'done' in result.data ? result.data.entryId : null;
}

/** What the page keeps of the current run, besides its state. */
interface RunInfo {
  /** The entry an undo started from; null for an unstar, whose report names its own. */
  readonly entryId: string | null;
  readonly keepSaved: boolean;
  /** The run's entry as it was when the run ended: the status keeps Undo while it is there (M1). */
  readonly ended: UndoEntry | null;
}

const NO_RUN: RunInfo = { entryId: null, keepSaved: true, ended: null };

function keepSavedOf(plan: BulkPlan): boolean {
  const action = plan.steps[0]?.action;
  return action?.kind === 'unstar' ? action.keepSaved : true;
}

/** Review M2: records from the report what the run changed on GitHub but not here. */
function useRecord(services: Services, runner: StarRunner, info: { current: RunInfo }) {
  const { t } = useT();
  const [state, setState] = useState({ recording: false, error: null as string | null });
  const onRecord = (): void => {
    const run = runner.state;
    if (run.phase !== 'done' || state.recording) {
      return;
    }
    setState({ recording: true, error: null });
    const { entryId, keepSaved } = info.current;
    const context = { mode: run.mode, entryId, keepSaved, names: run.names };
    void recordUnrecorded(services.db, { meta: services.meta }, context, run.result)
      .then(async (recorded) => {
        runner.replace(recorded.result);
        const ended = await entryNow(services.db, entryId ?? unstarEntryId(recorded.result));
        info.current = { ...info.current, ended };
        setState({ recording: false, error: recorded.error === null ? null : t(recorded.error) });
      })
      .catch(() => {
        setState({ recording: false, error: t('errors.userData.storage') });
      });
  };
  return {
    control: { onRecord, ...state },
    clear: () => setState({ recording: false, error: null }),
  };
}

/** Starts the runs on GitHub; the outcome of each goes to the status when its dialog closes. */
function useRuns(services: Services, setStatus: (outcome: BulkOutcome) => void) {
  const { t, locale } = useT();
  const runner = useStarRun();
  const { start, reset, name } = runner;
  const { db } = services;
  const info = useRef<RunInfo>(NO_RUN);
  // The report's wording follows it, so it is state as well as part of the info.
  const [keepSaved, setKeepSaved] = useState(true);
  const record = useRecord(services, runner, info);
  const deps = useCallback(
    (signal: AbortSignal, onProgress: (done: number, total: number) => void): UnstarDeps => {
      const { meta, client, canWriteStars, wait, throttle } = services;
      return { meta, client, canWriteStars, wait, throttle, signal, onProgress };
    },
    [services],
  );
  const unstar = useCallback(
    (plan: BulkPlan) => {
      info.current = { ...NO_RUN, keepSaved: keepSavedOf(plan) };
      setKeepSaved(keepSavedOf(plan));
      start('unstar', namesOf(plan), async (signal, onProgress) => {
        const result = await runUnstar(db, plan, deps(signal, onProgress));
        info.current = { ...info.current, ended: await entryNow(db, unstarEntryId(result)) };
        return result;
      });
    },
    [start, db, deps],
  );
  const restar = useCallback(
    async (entryId: string) => {
      info.current = { ...NO_RUN, entryId };
      // The dialog opens at once; the names of the entry follow (review M2).
      start('restar', new Map(), async (signal, onProgress) => {
        const result = await undoUnstar(db, entryId, deps(signal, onProgress));
        info.current = { ...info.current, ended: await entryNow(db, entryId) };
        return result;
      });
      name(await restarNames(db, entryId));
    },
    [start, name, db, deps],
  );
  const finish = (_mode: StarRunMode, result: StarRunResult): void => {
    reset();
    record.clear();
    setStatus(outcomeOfRun(result, { t, locale, entry: info.current.ended }));
  };
  return { runner, unstar, restar, finish, record: record.control, keepSaved };
}

export function BulkRunProvider(props: BulkRunProviderProps): ReactElement {
  const { t } = useT();
  const services = useServices(props);
  const { reminders } = useFollowUpServices();
  const [status, setStatus] = useState<BulkOutcome | null>(null);
  const { runner, unstar, restar, finish, record, keepSaved } = useRuns(services, setStatus);
  const undo = useCallback(
    async (entryId: string, label: UndoLabel): Promise<void> => {
      if (label.action === 'unstar') {
        await restar(entryId);
        return;
      }
      setStatus(await undoLocal(services.db, { meta: services.meta }, entryId, t, reminders));
    },
    [restar, services, t, reminders],
  );
  const value = useMemo(() => ({ status, setStatus, unstar, undo }), [status, unstar, undo]);
  return (
    <BulkRunsContext value={value}>
      {props.children}
      <StarRunDialog runner={runner} onClose={finish} keepSaved={keepSaved} record={record} />
    </BulkRunsContext>
  );
}

/** The page's runs; a part under WithBulkRuns always has them. */
export function useBulkRuns(): BulkRuns {
  const runs = useContext(BulkRunsContext);
  if (runs === null) {
    throw new Error('useBulkRuns needs a BulkRunProvider (or WithBulkRuns) above it.');
  }
  return runs;
}

/** The page's runs when there is a provider; otherwise its own, on the library services. */
export function WithBulkRuns(props: { readonly children: ReactNode }): ReactElement {
  const runs = useContext(BulkRunsContext);
  const { stores, canWriteStars, github } = useLibraryServices();
  return runs === null ? (
    <BulkRunProvider db={stores.db} canWriteStars={canWriteStars} github={github}>
      {props.children}
    </BulkRunProvider>
  ) : (
    <>{props.children}</>
  );
}
