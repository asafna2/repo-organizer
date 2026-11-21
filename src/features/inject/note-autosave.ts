// The autosave of the panel note, outside React. It writes about a second after the typing stops,
// one write at a time, and only text a person typed (a change by a page script disarms it, security
// review M-1). A blank body deletes a note, so a blank draft is never sent from here. The pacer
// keeps the automatic writes to half of the tab's budget (content-budget.ts), shared by every note
// of the tab, so typing cannot starve the other writes. Leaving flushes past the pacer: it is one
// write per typed change, and waiting would lose the text.
import type { MessageKey } from '@/shared/i18n/en';
import { CONTENT_BUDGET_LIMITS, CONTENT_BUDGET_WINDOW_MS } from '@/shared/messaging/content-budget';

export const NOTE_AUTOSAVE_DELAY_MS = 1000;
export const AUTOSAVES_PER_WINDOW = Math.floor(CONTENT_BUDGET_LIMITS.writes / 2);

export type AutosaveAnswer<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly error: MessageKey };

export interface AutosavePacer {
  /** How long until one more automatic write fits, in ms; 0 when it fits now. */
  readonly wait: () => number;
  readonly spend: () => void;
}

export function createAutosavePacer(now: () => number): AutosavePacer {
  let spent: readonly number[] = [];
  const recent = (): readonly number[] => {
    const at = now();
    spent = spent.filter((time) => at - time < CONTENT_BUDGET_WINDOW_MS);
    return spent;
  };
  return {
    wait: () => {
      const times = recent();
      const oldest = times[0];
      return times.length < AUTOSAVES_PER_WINDOW || oldest === undefined
        ? 0
        : oldest + CONTENT_BUDGET_WINDOW_MS - now();
    },
    spend: () => {
      spent = [...recent(), now()];
    },
  };
}

export interface NoteAutosaveOptions<T> {
  /** The text the background holds. */
  readonly saved: string;
  readonly write: (body: string) => Promise<AutosaveAnswer<T>>;
  readonly pacer: AutosavePacer;
  /** `current` is false when newer text was typed while this one was on its way. */
  readonly onSaved: (data: T, body: string, current: boolean) => void;
  readonly onFailed: (error: MessageKey) => void;
}

export interface NoteAutosave {
  /** The field changed; `trusted` says a person did it. */
  readonly typed: (text: string, trusted: boolean) => void;
  /** Writes a pending change now (leaving the page or the panel). */
  readonly flush: () => void;
  /** The person pressed Save on `text`. */
  readonly saveNow: (text: string) => void;
}

interface Core {
  readonly saved: string;
  readonly latest: string;
  readonly armed: boolean;
  readonly inFlight: string | null;
  readonly flushQueued: boolean;
  readonly timer: ReturnType<typeof setTimeout> | null;
}

interface Run<T> {
  readonly options: NoteAutosaveOptions<T>;
  readonly cell: { current: Core };
}

function patch<T>(run: Run<T>, change: Partial<Core>): void {
  const { cell } = run;
  cell.current = { ...cell.current, ...change };
}

function stopTimer<T>(run: Run<T>): void {
  const { timer } = run.cell.current;
  if (timer !== null) {
    clearTimeout(timer);
    patch(run, { timer: null });
  }
}

function hasChange({ armed, latest, saved }: Core): boolean {
  return armed && latest.trim() !== '' && latest !== saved;
}

function schedule<T>(run: Run<T>, delay: number): void {
  stopTimer(run);
  patch(run, {
    timer: setTimeout(() => {
      fire(run);
    }, delay),
  });
}

/** What is left to do once a write landed and newer text is waiting. */
function continueAfter<T>(run: Run<T>, queued: boolean): void {
  if (!hasChange(run.cell.current)) {
    return;
  }
  if (queued) {
    send(run);
  } else if (run.cell.current.timer === null) {
    schedule(run, run.options.pacer.wait());
  }
}

function settle<T>(run: Run<T>, body: string, answer: AutosaveAnswer<T>): void {
  const queued = run.cell.current.flushQueued;
  const current = run.cell.current.latest === body;
  patch(run, {
    inFlight: null,
    flushQueued: false,
    saved: answer.success ? body : run.cell.current.saved,
  });
  if (answer.success) {
    run.options.onSaved(answer.data, body, current);
  } else if (current) {
    run.options.onFailed(answer.error);
  }
  if (!current) {
    continueAfter(run, queued);
  }
}

function send<T>(run: Run<T>): void {
  const body = run.cell.current.latest;
  patch(run, { inFlight: body });
  run.options.pacer.spend();
  run.options.write(body).then(
    (answer) => {
      settle(run, body, answer);
    },
    () => {
      settle(run, body, { success: false, error: 'errors.messaging.failed' });
    },
  );
}

function fire<T>(run: Run<T>): void {
  patch(run, { timer: null });
  if (!hasChange(run.cell.current) || run.cell.current.inFlight !== null) {
    return;
  }
  const wait = run.options.pacer.wait();
  if (wait > 0) {
    schedule(run, wait);
  } else {
    send(run);
  }
}

function flush<T>(run: Run<T>): void {
  stopTimer(run);
  const core = run.cell.current;
  if (!hasChange(core)) {
    return;
  }
  if (core.inFlight === null) {
    send(run);
  } else if (core.inFlight !== core.latest) {
    patch(run, { flushQueued: true });
  }
}

export function createNoteAutosave<T>(options: NoteAutosaveOptions<T>): NoteAutosave {
  const run: Run<T> = {
    options,
    cell: {
      current: {
        saved: options.saved,
        latest: options.saved,
        armed: false,
        inFlight: null,
        flushQueued: false,
        timer: null,
      },
    },
  };
  return {
    typed: (text, trusted) => {
      stopTimer(run);
      patch(run, { latest: text, armed: trusted });
      if (hasChange(run.cell.current)) {
        schedule(run, NOTE_AUTOSAVE_DELAY_MS);
      }
    },
    flush: () => {
      flush(run);
    },
    saveNow: (text) => {
      patch(run, { latest: text, armed: true });
      flush(run);
    },
  };
}
