// The settings screen's view of Gist sync (T8.09): the state from `gist/status`, and the actions
// the screens send (protocol-gist.ts). Every answer carries the state, so the screen follows it
// without asking again. A refused message or a failed run leaves its i18n key in `error`; no
// message here carries the token or the gist's content, and nothing is logged.
import { useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { MessageResponse, ResponseData } from '@/shared/messaging/protocol';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';

export type GistBackupView = ResponseData<'gist/listBackups'>['backups'][number];

export type GistAction =
  'enable' | 'sync' | 'disable' | 'delete' | 'confirm' | 'restore' | 'backups' | 'reset';

type Outcome = ResponseData<'gist/syncNow'>['outcome'];

export interface GistSync {
  readonly status: GistStatusView | null;
  readonly busy: GistAction | null;
  readonly error: MessageKey | null;
  /** A restore just finished (the notice after it, SettingsAlerts). */
  readonly restored: boolean;
  readonly backups: readonly GistBackupView[] | null;
  readonly enable: (confirmMassDelete?: string) => Promise<boolean>;
  readonly syncNow: () => Promise<void>;
  readonly disable: () => Promise<void>;
  readonly deleteGist: () => Promise<boolean>;
  readonly confirmMassDelete: (token: string) => Promise<void>;
  readonly loadBackups: () => Promise<void>;
  readonly restore: (id: string) => Promise<boolean>;
  /** The damaged gist: delete it, then turn sync on again from this device. */
  readonly reset: () => Promise<void>;
}

/** The key of a run that did not sync, or null. */
function outcomeError(outcome: Outcome): MessageKey | null {
  if (outcome.status === 'failed') {
    return outcome.error.messageKey;
  }
  return outcome.status === 'busy' ? 'errors.gist.busy' : null;
}

function useGistState() {
  const [status, setStatus] = useState<GistStatusView | null>(null);
  const [busy, setBusy] = useState<GistAction | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [restored, setRestored] = useState(false);
  const [backups, setBackups] = useState<readonly GistBackupView[] | null>(null);
  useEffect(() => {
    let live = true;
    void sendMessage('gist/status', {}).then((answer) => {
      if (live && answer.success) {
        setStatus(answer.data.status);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return {
    status,
    setStatus,
    busy,
    setBusy,
    error,
    setError,
    restored,
    setRestored,
    backups,
    setBackups,
  };
}

type State = ReturnType<typeof useGistState>;

/** Runs one action: busy while it runs, the state and the error from its answer. */
function runner(state: State) {
  return async <T extends { readonly status: GistStatusView; readonly outcome?: Outcome }>(
    action: GistAction,
    send: () => Promise<MessageResponse<T>>,
  ): Promise<boolean> => {
    state.setBusy(action);
    state.setError(null);
    const answer = await send();
    state.setBusy(null);
    if (!answer.success) {
      state.setError(answer.error);
      return false;
    }
    state.setStatus(answer.data.status);
    const failed = answer.data.outcome === undefined ? null : outcomeError(answer.data.outcome);
    state.setError(failed);
    return failed === null;
  };
}

function useActions(state: State) {
  const run = runner(state);
  const enable = async (token?: string): Promise<boolean> => {
    const done = await run('enable', () =>
      sendMessage('gist/enable', {
        acknowledgedSecretNotPrivate: true,
        ...(token === undefined ? {} : { confirmMassDelete: token }),
      }),
    );
    state.setRestored(false);
    return done;
  };
  const deleteGist = () => run('delete', () => sendMessage('gist/deleteGist', { confirmed: true }));
  return {
    enable,
    syncNow: async () => {
      await run('sync', () => sendMessage('gist/syncNow', {}));
    },
    disable: async () => {
      await run('disable', () => sendMessage('gist/disable', {}));
    },
    deleteGist,
    confirmMassDelete: async (token: string) => {
      await run('confirm', () => sendMessage('gist/confirmMassDelete', { token }));
    },
    reset: async () => {
      if (await deleteGist()) {
        await enable();
      }
    },
  };
}

function useBackups(state: State) {
  const run = runner(state);
  return {
    loadBackups: async () => {
      state.setBusy('backups');
      const answer = await sendMessage('gist/listBackups', {});
      state.setBusy(null);
      state.setBackups(answer.success ? answer.data.backups : []);
      state.setError(answer.success ? null : answer.error);
    },
    restore: async (id: string) => {
      const done = await run('restore', () =>
        sendMessage('gist/restoreBackup', { id, confirmed: true }),
      );
      state.setRestored(done);
      return done;
    },
  };
}

export function useGistSync(): GistSync {
  const state = useGistState();
  const actions = useActions(state);
  const backups = useBackups(state);
  return {
    status: state.status,
    busy: state.busy,
    error: state.error,
    restored: state.restored,
    backups: state.backups,
    ...actions,
    ...backups,
  };
}
