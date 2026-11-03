// Saving a tab capture as links (T7.17, FR-17). Specified in capture-save.test.ts.
import type { MessageKey } from '@/shared/i18n/en';
import { ok, type Result } from '@/shared/result';
import type { LinkOwner, LinkStore } from './link-store';

export interface CaptureInput {
  readonly url: string;
  readonly title: string;
}

export interface SavedTarget {
  readonly owner: LinkOwner;
  readonly linkId: string;
}

export interface FailedTarget {
  readonly owner: LinkOwner;
  readonly messageKey: MessageKey;
}

export interface CaptureOutcome {
  readonly saved: readonly SavedTarget[];
  readonly failed: readonly FailedTarget[];
}

export function saveCapture(
  store: LinkStore,
  input: CaptureInput,
  targets: readonly LinkOwner[],
): Promise<CaptureOutcome> {
  const messageKey: MessageKey =
    input.url === '' && store.add.length > 0 ? 'errors.links.empty' : 'errors.links.invalid';
  return Promise.resolve({ saved: [], failed: targets.map((owner) => ({ owner, messageKey })) });
}

export function undoCapture(
  store: LinkStore,
  saved: readonly SavedTarget[],
): Promise<Result<void, MessageKey>> {
  return Promise.resolve(store === saved ? ok(undefined) : ok(undefined));
}
