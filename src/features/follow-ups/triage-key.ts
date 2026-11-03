// The `d` key of the unsorted queue (P5, T5.07).

export const FOLLOW_UP_TRIAGE_KEY = 'd';

/** The fields of a KeyboardEvent the check reads. */
export interface TriageKeyEvent {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const isFollowUpTriageKey: (event: TriageKeyEvent) => boolean = notImplemented;
