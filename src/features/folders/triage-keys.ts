// T4.08, FR-07: the keys of the triage queue.

export type TriageAction = 'tag' | 'folder' | 'next' | 'previous' | 'skip' | 'open';

export const TRIAGE_KEYS: Readonly<Record<TriageAction, string>> = {
  tag: 't',
  folder: 'f',
  next: 'j',
  previous: 'k',
  skip: 's',
  open: 'o',
};

export interface TriageKey {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  /** Whether the key was typed in a field. */
  readonly editable: boolean;
}

export function triageAction(event: TriageKey): TriageAction | null {
  throw new Error(`not implemented: ${event.key}`);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  throw new Error(`not implemented: ${target === null ? 'none' : 'target'}`);
}
