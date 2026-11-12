// Try-out 2026-11-12 (D58): the state of the popup's quick save. Code review M3: the background
// saves and opens the dashboard (`saved/quickSave`), since Chrome closes the popup as soon as it
// loses the focus; the popup asks, closes itself on a save, and says why not otherwise. L5: a
// request that throws ends as a failure too, never as a popup that stays busy.
import { useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { MessageResponse } from '@/shared/messaging/protocol';
import type { QuickSaveAnswer, QuickSaveFailure } from '@/shared/messaging/protocol-library';

export type SendQuickSave = (fullName: string) => Promise<MessageResponse<QuickSaveAnswer>>;

export const sendQuickSave: SendQuickSave = (fullName) =>
  sendMessage('saved/quickSave', { fullName });

export type QuickSaveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  /** Saved: the background opens the dashboard, and the popup closes. */
  | { readonly kind: 'saved' }
  | { readonly kind: 'failed'; readonly failure: QuickSaveFailure };

export interface QuickSave {
  readonly state: QuickSaveState;
  readonly save: () => void;
}

function failure(messageKey: MessageKey): QuickSaveState {
  return { kind: 'failed', failure: { kind: 'other', messageKey } };
}

function stateOf(answer: MessageResponse<QuickSaveAnswer>): QuickSaveState {
  if (!answer.success) {
    return failure(answer.error);
  }
  return answer.data.status === 'failed'
    ? { kind: 'failed', failure: answer.data.failure }
    : { kind: 'saved' };
}

export function useQuickSave(
  fullName: string,
  onSaved: () => void,
  send: SendQuickSave = sendQuickSave,
): QuickSave {
  const [state, setState] = useState<QuickSaveState>({ kind: 'idle' });
  const save = (): void => {
    setState({ kind: 'busy' });
    void send(fullName)
      .then((answer) => {
        const next = stateOf(answer);
        setState(next);
        if (next.kind === 'saved') {
          onSaved();
        }
      })
      .catch(() => {
        setState(failure('errors.messaging.failed'));
      });
  };
  return { state, save };
}
