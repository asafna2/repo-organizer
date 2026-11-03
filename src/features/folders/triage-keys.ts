// T4.08, FR-07 (Triage.dc.html): the keys of the triage queue: t focuses the tag field, f the
// folder tree, j and k move to the next and the previous repository, s skips the current one for
// this session (D19: nothing is stored), o opens it on GitHub. A key typed in a field, or with
// Ctrl, Meta or Alt (a browser shortcut), is never an action. The follow-up key (d) arrives with
// follow-ups in P5. Pure, apart from reading what kind of element a key was typed in.

export type TriageAction = 'tag' | 'folder' | 'next' | 'previous' | 'skip' | 'open';

export const TRIAGE_KEYS: Readonly<Record<TriageAction, string>> = {
  tag: 't',
  folder: 'f',
  next: 'j',
  previous: 'k',
  skip: 's',
  open: 'o',
};

const ACTIONS: readonly TriageAction[] = ['tag', 'folder', 'next', 'previous', 'skip', 'open'];

export interface TriageKey {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  /** Whether the key was typed in a field. */
  readonly editable: boolean;
}

/** The action of a key, or null when it is not one of the queue's keys here. */
export function triageAction(event: TriageKey): TriageAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.editable) {
    return null;
  }
  const key = event.key.toLowerCase();
  return ACTIONS.find((action) => TRIAGE_KEYS[action] === key) ?? null;
}

const FIELD_TAGS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Whether text typed at `target` goes into a field (an input, a text area, editable content). */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    FIELD_TAGS.has(target.tagName) ||
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  );
}
