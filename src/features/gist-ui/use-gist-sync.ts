// The settings screen's view of Gist sync (T8.09): the state from `gist/status`, kept live
// (use-gist-status.ts), and the actions the screens send (protocol-gist.ts). Every answer carries
// the state, so the screen follows it without asking again.
// UI review H2, M2: one action runs at a time (a ref guards against a second press before the
// screen disables the controls), and each failure is kept for the surface its action lives on
// (the status row, the steps, the stopped deletion, the damaged gist, a dialog), so it is shown
// there and nowhere else; a dialog clears its surface when it opens. No message here carries the
// token or the gist's content, and nothing is logged.
import { useRef, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { MessageResponse, ResponseData } from '@/shared/messaging/protocol';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { useGistStatus } from './use-gist-status';

export type GistBackupView = ResponseData<'gist/listBackups'>['backups'][number];

export type GistAction =
  'enable' | 'sync' | 'disable' | 'delete' | 'confirm' | 'restore' | 'backups' | 'dismiss';

/** Where an action's failure is shown. */
export type GistSurface = 'on' | 'enable' | 'massDelete' | 'damaged' | 'dialog';

export type GistErrors = Readonly<Partial<Record<GistSurface, MessageKey>>>;

type Outcome = ResponseData<'gist/syncNow'>['outcome'];

export interface GistSync {
  readonly status: GistStatusView | null;
  /** Why the state could not be read (UI review M4), or null. */
  readonly statusError: MessageKey | null;
  /** Reads the state again. */
  readonly refresh: () => void;
  /** The action in flight, or null; every other action waits. */
  readonly busy: GistAction | null;
  readonly errors: GistErrors;
  /** A restore just finished (the notice after it, SettingsAlerts). */
  readonly restored: boolean;
  readonly backups: readonly GistBackupView[] | null;
  readonly enable: (confirmMassDelete?: string, surface?: GistSurface) => Promise<boolean>;
  readonly syncNow: (surface?: GistSurface) => Promise<void>;
  readonly disable: () => Promise<boolean>;
  readonly deleteGist: () => Promise<boolean>;
  readonly confirmMassDelete: (token: string) => Promise<void>;
  /** Clears the one-time notice of repaired folders (UI review M8). */
  readonly dismissNotice: () => Promise<void>;
  readonly loadBackups: () => Promise<void>;
  readonly restore: (id: string) => Promise<boolean>;
  readonly clearError: (surface: GistSurface) => void;
}

/** The key of a run that did not sync, or null. */
function outcomeError(outcome: Outcome): MessageKey | null {
  if (outcome.status === 'failed') {
    return outcome.error.messageKey;
  }
  return outcome.status === 'busy' ? 'errors.gist.busy' : null;
}

/**
 * The errors without the status row's error once the live state shows a good sync newer than
 * the one shown when the error came (re-review N2); the same object when nothing goes.
 */
function withoutStaleOn(
  errors: GistErrors,
  status: GistStatusView | null,
  onSeen: string | null,
): GistErrors {
  const syncedSince =
    status !== null &&
    status.phase === 'idle' &&
    status.lastError === null &&
    status.lastSyncedAt !== onSeen;
  if (!syncedSince || errors.on === undefined) {
    return errors;
  }
  return Object.fromEntries(Object.entries(errors).filter(([surface]) => surface !== 'on'));
}

function useGistState() {
  const { status, error: statusError, setStatus, refresh } = useGistStatus();
  const [busy, setBusy] = useState<GistAction | null>(null);
  const [errors, setErrors] = useState<GistErrors>({});
  // The last sync shown when the status row's error came (re-review N2).
  const [onSeen, setOnSeen] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [backups, setBackups] = useState<readonly GistBackupView[] | null>(null);
  const inFlight = useRef(false);
  const setError = (
    surface: GistSurface,
    key: MessageKey | null,
    seen: GistStatusView | null = status,
  ) => {
    if (surface === 'on' && key !== null) {
      setOnSeen(seen?.lastSyncedAt ?? null);
    }
    setErrors((current) => ({ ...current, [surface]: key ?? undefined }));
  };
  // Dropped from the state, not only hidden, so a later run does not bring it back; adjusted
  // while rendering (React's pattern for a value that changed), not in an effect.
  const kept = withoutStaleOn(errors, status, onSeen);
  if (kept !== errors) {
    setErrors(kept);
  }
  return {
    ...{ status, statusError, refresh, setStatus, busy, setBusy, setError },
    ...{ errors: kept, restored, setRestored },
    ...{ backups, setBackups, inFlight },
  };
}

type State = ReturnType<typeof useGistState>;

/**
 * Runs one action on its surface: refused while another runs, busy while it runs, the state and
 * the surface's error from its answer. Resolves true when the action did what it was asked.
 */
function runner(state: State) {
  return async <T extends { readonly status: GistStatusView; readonly outcome?: Outcome }>(
    action: GistAction,
    surface: GistSurface,
    send: () => Promise<MessageResponse<T>>,
  ): Promise<boolean> => {
    const { inFlight } = state;
    if (inFlight.current) {
      return false;
    }
    inFlight.current = true;
    state.setBusy(action);
    state.setError(surface, null);
    const answer = await send();
    inFlight.current = false;
    state.setBusy(null);
    if (!answer.success) {
      state.setError(surface, answer.error);
      return false;
    }
    state.setStatus(answer.data.status);
    const failed = answer.data.outcome === undefined ? null : outcomeError(answer.data.outcome);
    state.setError(surface, failed, answer.data.status);
    return failed === null;
  };
}

function useActions(state: State) {
  const run = runner(state);
  return {
    enable: async (token?: string, surface: GistSurface = 'enable'): Promise<boolean> => {
      const done = await run('enable', surface, () =>
        sendMessage('gist/enable', {
          acknowledgedSecretNotPrivate: true,
          ...(token === undefined ? {} : { confirmMassDelete: token }),
        }),
      );
      state.setRestored(false);
      return done;
    },
    syncNow: async (surface: GistSurface = 'on') => {
      await run('sync', surface, () => sendMessage('gist/syncNow', {}));
    },
    disable: () => run('disable', 'on', () => sendMessage('gist/disable', {})),
    deleteGist: () =>
      run('delete', 'dialog', () => sendMessage('gist/deleteGist', { confirmed: true })),
    dismissNotice: async () => {
      await run('dismiss', 'on', () => sendMessage('gist/dismissNotice', {}));
    },
    confirmMassDelete: async (token: string) => {
      await run('confirm', 'massDelete', () => sendMessage('gist/confirmMassDelete', { token }));
    },
  };
}

function useBackups(state: State) {
  const run = runner(state);
  return {
    loadBackups: async () => {
      // UI review L1, M4: the list is read anew each time, and a failed read is no empty list.
      state.setBackups(null);
      state.setError('dialog', null);
      const answer = await sendMessage('gist/listBackups', {});
      state.setBackups(answer.success ? answer.data.backups : null);
      state.setError('dialog', answer.success ? null : answer.error);
    },
    restore: async (id: string) => {
      const done = await run('restore', 'dialog', () =>
        sendMessage('gist/restoreBackup', { id, confirmed: true }),
      );
      state.setRestored(done);
      return done;
    },
  };
}

export function useGistSync(): GistSync {
  const state = useGistState();
  return {
    status: state.status,
    statusError: state.statusError,
    refresh: state.refresh,
    busy: state.busy,
    errors: state.errors,
    restored: state.restored,
    backups: state.backups,
    ...useActions(state),
    ...useBackups(state),
    clearError: (surface) => {
      state.setError(surface, null);
    },
  };
}
