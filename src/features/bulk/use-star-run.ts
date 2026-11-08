// The state of one run on GitHub (T6.13, T6.08): an unstar, or the undo of an unstar entry, which
// stars the repositories again. It counts while it runs, can be cancelled before the next
// repository (the runner's abort signal), and keeps its result for the report. The page hosts it
// once (BulkRunProvider, Phase 6 UI review H1), so it outlives a route change; when the page
// itself goes away, the run stops before the next repository, and the runner frees its lock.
// Code review M6: while it waits long for the write budget, it knows until when.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { err, type Result } from '@/shared/result';
import type { RestarReport, UnstarError, UnstarReport } from './unstar-runner';

export type StarRunMode = 'unstar' | 'restar';
export type StarRunResult = Result<UnstarReport | RestarReport, UnstarError>;
export type StarRun = (
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
  onWaiting: (retryAt: number | null) => void,
) => Promise<StarRunResult>;

export type StarRunState =
  | { readonly phase: 'idle' }
  | {
      readonly phase: 'running';
      readonly mode: StarRunMode;
      readonly done: number;
      readonly total: number;
      readonly names: ReadonlyMap<number, string>;
      /** When the long wait for the write budget ends; null while the run does not wait long. */
      readonly waitingUntil: number | null;
    }
  | {
      readonly phase: 'done';
      readonly mode: StarRunMode;
      readonly result: StarRunResult;
      readonly names: ReadonlyMap<number, string>;
    };

const STORAGE_FAILED: UnstarError = { code: 'gone', messageKey: 'errors.userData.storage' };

type Running = Extract<StarRunState, { phase: 'running' }>;

/** The changes a running run reports: its count, and its long waits (review M6). */
function runningUpdates(setState: Dispatch<SetStateAction<StarRunState>>) {
  const update = (change: (current: Running) => Running): void => {
    setState((current) => (current.phase === 'running' ? change(current) : current));
  };
  return {
    progress: (done: number, total: number): void => {
      update((current) => ({ ...current, done, total }));
    },
    waiting: (waitingUntil: number | null): void => {
      update((current) =>
        current.waitingUntil === waitingUntil ? current : { ...current, waitingUntil },
      );
    },
  };
}

/** One run at a time on this page; the runner's lock keeps it one across pages. */
export function useStarRun() {
  const [state, setState] = useState<StarRunState>({ phase: 'idle' });
  const controller = useRef<AbortController | null>(null);
  // The page goes away: the run stops before the next repository (review H1).
  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );
  const start = useCallback(
    (mode: StarRunMode, names: ReadonlyMap<number, string>, run: StarRun): void => {
      const abort = new AbortController();
      controller.current = abort;
      setState({ phase: 'running', mode, done: 0, total: names.size, names, waitingUntil: null });
      const { progress, waiting } = runningUpdates(setState);
      void run(abort.signal, progress, waiting)
        .catch((): StarRunResult => err(STORAGE_FAILED))
        .then((result) => {
          // The names may have come after the start (name()): keep them.
          setState((current) => ({
            phase: 'done',
            mode,
            result,
            names: current.phase === 'idle' ? names : current.names,
          }));
        });
    },
    [],
  );
  const cancel = useCallback(() => {
    controller.current?.abort();
  }, []);
  const reset = useCallback(() => {
    setState({ phase: 'idle' });
  }, []);
  /** The result after the report recorded what the run could not (review M2). */
  const replace = useCallback((result: StarRunResult) => {
    setState((current) => (current.phase === 'done' ? { ...current, result } : current));
  }, []);
  /** The names of the run's repositories, when they come after its start (an undo reads them). */
  const name = useCallback((names: ReadonlyMap<number, string>) => {
    setState((current) => (current.phase === 'idle' ? current : { ...current, names }));
  }, []);
  return { state, start, cancel, reset, name, replace };
}

export type StarRunner = ReturnType<typeof useStarRun>;
