// The `d` key of the unsorted queue (P5, T5.07): it opens the follow-up picker for the current
// repository, next to `t`, `f`, `j`, `k`, `s` and `o` of Phase 4. A Latin layout is matched by
// the character, so Dvorak and the like work; a non-Latin layout (Hebrew types a gimel there) by
// the physical key. Shortcuts with Ctrl, Alt or Meta belong to the browser and are left alone.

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

const LATIN_LETTER = /^[a-z]$/iu;

export function isFollowUpTriageKey(event: TriageKeyEvent): boolean {
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) {
    return false;
  }
  return LATIN_LETTER.test(event.key)
    ? event.key.toLowerCase() === FOLLOW_UP_TRIAGE_KEY
    : event.code === 'KeyD';
}
