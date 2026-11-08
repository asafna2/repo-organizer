// T4.08, FR-07 (Triage.dc.html): the keys of the triage queue: t focuses the tag field, f the
// folder tree, j and k move to the next and the previous repository, s skips the current one for
// this session (D19: nothing is stored), o opens it on GitHub. A key typed in a field, or with
// Ctrl, Meta or Alt (a browser shortcut), is never an action. The follow-up key (d) arrives with
// follow-ups in P5. Pure, apart from reading what kind of element a key was typed in. Phase 4
// review H1: a Latin layout is matched by its letters (so Dvorak and the like work), and a
// non-Latin one by the physical key (`KeyboardEvent.code`): Hebrew, the default locale, types U+05D7
// on the J key, and triage works without switching the layout. The `d` key of P5 does the same.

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

const LATIN_LETTER = /^[a-z]$/iu;

/** The physical key of each action: `KeyT` for t, and so on. */
const BY_CODE: ReadonlyMap<string, TriageAction> = new Map(
  ACTIONS.map((action) => [`Key${TRIAGE_KEYS[action].toUpperCase()}`, action] as const),
);

export interface TriageKey {
  readonly key: string;
  /** The physical key (`KeyboardEvent.code`), when known. */
  readonly code?: string;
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
  if (LATIN_LETTER.test(event.key)) {
    const key = event.key.toLowerCase();
    return ACTIONS.find((action) => TRIAGE_KEYS[action] === key) ?? null;
  }
  return BY_CODE.get(event.code ?? '') ?? null;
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
