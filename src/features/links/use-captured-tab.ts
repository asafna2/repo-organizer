// The tab a capture saves (T7.17, T7.18, PRD 3.2): asked once from the background with
// `capture/activeTab`, which answers the pending context menu capture and removes it on that first
// read, else the active tab. So the request is made exactly once per page: a second one (React's
// StrictMode runs effects twice, a re-render after the settings load) would find the pending
// capture gone and save the wrong tab. Every run of the effect listens to that one request.
import { useEffect, useRef, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { MessageResponse } from '@/shared/messaging/protocol';
import type { CapturedTab } from '@/shared/messaging/protocol-library';

export type ReadCapturedTab = () => Promise<MessageResponse<CapturedTab>>;

/** The answer of the tab's ask when it already came, else undefined. */
export type PeekCapturedTab = () => MessageResponse<CapturedTab> | undefined;

export type CapturedTabState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly tab: CapturedTab }
  | { readonly kind: 'failed'; readonly messageKey: MessageKey };

export const readActiveTab: ReadCapturedTab = () => sendMessage('capture/activeTab', {});

const LOADING: CapturedTabState = { kind: 'loading' };

function stateOf(answer: MessageResponse<CapturedTab>): CapturedTabState {
  return answer.success
    ? { kind: 'ready', tab: answer.data }
    : { kind: 'failed', messageKey: answer.error };
}

export function useCapturedTab(
  read: ReadCapturedTab = readActiveTab,
  peek?: PeekCapturedTab,
): CapturedTabState {
  const [state, setState] = useState<CapturedTabState>(() =>
    peek === undefined ? LOADING : LOADING,
  );
  const request = useRef<Promise<MessageResponse<CapturedTab>> | null>(null);

  useEffect(() => {
    let active = true;
    request.current ??= read();
    void request.current.then((answer) => {
      if (active) {
        setState(stateOf(answer));
      }
    });
    return () => {
      active = false;
    };
  }, [read]);

  return state;
}
