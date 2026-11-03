// Saving a tab capture (T7.17, FR-17): one link per picked destination, a repository or a folder,
// through the link store, so the one link schema, the cap of 50 links per owner and the rule of
// no URL twice per owner all apply as in the details pane. The destinations are written one after
// another; one that refuses the link is reported with its message and the others still get it.
// Undo removes exactly the links this save added (Capture.dc.html: "Undo" after "Link saved").
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import type { LinkOwner, LinkStore } from './link-store';

export interface CaptureInput {
  readonly url: string;
  /** Empty: the store names the link after its host. */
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

const EMPTY: CaptureOutcome = { saved: [], failed: [] };

export async function saveCapture(
  store: LinkStore,
  input: CaptureInput,
  targets: readonly LinkOwner[],
): Promise<CaptureOutcome> {
  return targets.reduce<Promise<CaptureOutcome>>(async (previous, owner) => {
    const outcome = await previous;
    const added = await store.add(owner, { url: input.url, title: input.title });
    return added.success
      ? { ...outcome, saved: [...outcome.saved, { owner, linkId: added.data.id }] }
      : {
          ...outcome,
          failed: [...outcome.failed, { owner, messageKey: added.error.messageKey }],
        };
  }, Promise.resolve(EMPTY));
}

/** Removes the links a save added; the first failure is reported, the rest are still tried. */
export async function undoCapture(
  store: LinkStore,
  saved: readonly SavedTarget[],
): Promise<Result<void, MessageKey>> {
  const results = await saved.reduce<Promise<readonly MessageKey[]>>(async (previous, target) => {
    const failures = await previous;
    const removed = await store.remove(target.linkId);
    return removed.success ? failures : [...failures, removed.error.messageKey];
  }, Promise.resolve([]));
  const [first] = results;
  return first === undefined ? ok(undefined) : err(first);
}
