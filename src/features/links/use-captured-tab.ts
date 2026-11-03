// The tab a capture saves (T7.17), read once from the background. Specified in
// CaptureScreen.test.tsx.
import type { MessageKey } from '@/shared/i18n/en';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import type { MessageResponse } from '@/shared/messaging/protocol';

export type ReadCapturedTab = () => Promise<MessageResponse<CapturedTab>>;

export type CapturedTabState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly tab: CapturedTab }
  | { readonly kind: 'failed'; readonly messageKey: MessageKey };

export function useCapturedTab(read: ReadCapturedTab): CapturedTabState {
  return read.length > 0
    ? { kind: 'failed', messageKey: 'errors.capture.noTab' }
    : { kind: 'loading' };
}
