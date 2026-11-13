// D60 (2026-11-13, the user's choice B+D): the note card of the note row (RepoNoteRow.tsx). It
// opens on a person's pointer that rests 250ms on the note, or on a click of the note (Enter and
// Space click a button). A click goes through useSeen, like every action of the closed panel: a
// refusal speaks in the status line and in Diagnostics. A hover does not: useSeen would speak on
// every move, so the hover asks `trust` and `refusal` itself and stays silent when either says
// no. Security review M1, code review M4: only a trusted move of a mouse or a pen on the note
// starts the wait (the browser also says a pointer is over the note when the page scrolls or moves
// it under a resting pointer, with no move), and when the wait ends the note must still be under
// the pointer (`:hover`, which the page cannot hold back as it can a pointerout) and the host in
// sight (`refusalOf`). Code review H1: the card remembers how it opened. A card the hover opened
// closes 200ms after the pointer left the note and the card, and a click on the note pins it (a
// person reaching the note and clicking it often takes more than 250ms); a card a click opened or
// pinned stays when the pointer leaves, and the next click closes it. Code review L1: leaving
// always starts the wait to close, which asks how the card opened only when it ends; L8: not with
// a button held (a drag that selects text). The card cannot open while the details are open, and
// their opening closes it for good (not only while they are open). It also closes on what
// note-card-dismiss.ts listens for; a focus inside the closing card goes back to the note
// (RepoNoteCard.tsx). Touch has no hover: a tap is the click.
import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type PointerEvent,
  type RefObject,
  type SetStateAction,
  type SyntheticEvent,
} from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useInjectServices, useSeen, useTrusted } from './inject-services';
import { listenForDismiss } from './note-card-dismiss';
import { measureCard, type CardPlace } from './note-card-place';

/** The panel's status line: why a click was refused; null clears it. */
type OnError = (error: MessageKey | null) => void;

/** How long a pointer stays on the note before the card opens. */
export const HOVER_OPEN_MS = 250;
/** How long the pointer may be off the note and the card before the card closes. */
export const HOVER_CLOSE_MS = 200;

/** How the card opened: a hover (it closes when the pointer leaves) or a click (it stays). */
type CardMode = 'hover' | 'click';

interface OpenCard {
  readonly place: CardPlace;
  readonly mode: CardMode;
}

/** The note button and the card, which the row draws; the hook reads them outside render only. */
export interface NoteCardRefs {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly cardRef: RefObject<HTMLDivElement | null>;
}

export interface NoteCardControls {
  /** Where the card is drawn; null while it is closed. */
  readonly place: CardPlace | null;
  /** The note's click: opens through the visibility gate, pins a hover's card, or closes. */
  readonly toggle: (event: SyntheticEvent) => void;
  readonly enterNote: (event: PointerEvent) => void;
  /** A move on the note: a person's mouse or pen starts the wait of the hover. */
  readonly moveOnNote: (event: PointerEvent) => void;
  readonly enterCard: (event: PointerEvent) => void;
  /** The pointer left the note or the card. */
  readonly leave: (event: PointerEvent) => void;
  /** Code review L3: the top layer refused the card, which goes to the panel instead. */
  readonly inPanel: () => void;
}

interface Timer {
  readonly start: (ms: number, run: () => void) => void;
  readonly stop: () => void;
  readonly running: () => boolean;
}

function createTimer(): Timer {
  let pending: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    if (pending !== null) {
      clearTimeout(pending);
      pending = null;
    }
  };
  const start = (ms: number, run: () => void) => {
    stop();
    pending = setTimeout(() => {
      pending = null;
      run();
    }, ms);
  };
  return { start, stop, running: () => pending !== null };
}

/** A timer of the component that stops when the component leaves. */
function useTimer(): Timer {
  const [timer] = useState(createTimer);
  useEffect(() => timer.stop, [timer]);
  return timer;
}

/** What the click and the hover of the note act on: the card's mode, its timers and changes. */
interface CardState {
  readonly mode: CardMode | null;
  readonly blocked: boolean;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly opening: Timer;
  readonly closing: Timer;
  readonly show: (mode: CardMode) => void;
  readonly pin: () => void;
  readonly close: () => void;
  /** Closes the card if a hover opened it, as it is when the wait to close ends. */
  readonly closeHover: () => void;
}

/** The host of the closed root around `element`, or null outside one (tests). */
function hostOf(element: Element): HTMLElement | null {
  const root = element.getRootNode();
  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null;
}

/** The click of the note: it opens through useSeen, pins a hover's card, or closes a click's. */
function useToggle(state: CardState, onError: OnError): (event: SyntheticEvent) => void {
  const seen = useSeen('repo-page', onError);
  const trusted = useTrusted();
  const { mode, blocked, opening, show, pin, close } = state;
  return (event) => {
    opening.stop();
    if (mode !== null) {
      if (trusted(event)) {
        (mode === 'hover' ? pin : close)();
      }
    } else if (!blocked && seen(event)) {
      // Code review L8 (round 3), as for "Show details": an earlier refusal leaves with this.
      onError(null);
      show('click');
    }
  };
}

const isTouch = (event: PointerEvent) => event.pointerType === 'touch';
/** A mouse or a pen that moved: touch has no hover, and a hover update after a scroll no move. */
const isMove = (event: PointerEvent) =>
  (event.pointerType === 'mouse' || event.pointerType === 'pen') &&
  (event.movementX !== 0 || event.movementY !== 0);

/**
 * Security review M1, code review M4: the hover's wait starts on a trusted move on a host in sight,
 * once; when it ends, the note must still be under the pointer and the host in sight, or nothing
 * opens, silently.
 */
function useHover(state: CardState) {
  const { trust, refusal, refusalOf } = useInjectServices();
  const { mode, blocked, buttonRef, opening, closing, show, closeHover } = state;
  const openIfStill = () => {
    const button = buttonRef.current;
    if (button !== null && button.matches(':hover') && refusalOf(hostOf(button)) === null) {
      show('hover');
    }
  };
  const mayWait = (event: PointerEvent) =>
    mode === null && !blocked && !opening.running() && trust(event.nativeEvent);
  return {
    enterNote: (event: PointerEvent) => {
      if (!isTouch(event)) {
        closing.stop();
      }
    },
    moveOnNote: (event: PointerEvent) => {
      if (isMove(event) && mayWait(event) && refusal(event.nativeEvent) === null) {
        opening.start(HOVER_OPEN_MS, openIfStill);
      }
    },
    enterCard: (event: PointerEvent) => {
      if (!isTouch(event)) {
        closing.stop();
      }
    },
    leave: (event: PointerEvent) => {
      if (!isTouch(event)) {
        opening.stop();
        // Code review L8: a button held is a drag, as when it selects text in the card.
        if (event.buttons === 0) {
          closing.start(HOVER_CLOSE_MS, closeHover);
        }
      }
    },
  };
}

/** How the mode of an open card changes: a hover's card is pinned, or it closes. */
function modeChanges(setWanted: Dispatch<SetStateAction<OpenCard | null>>, closing: Timer) {
  return {
    pin: () => {
      closing.stop();
      setWanted((current) => (current === null ? null : { ...current, mode: 'click' }));
    },
    closeHover: () => {
      setWanted((current) => (current?.mode === 'hover' ? null : current));
    },
  };
}

/** While the card is open, what closes it besides the pointer (note-card-dismiss.ts). */
function useDismiss(open: boolean, { buttonRef, cardRef }: NoteCardRefs, close: () => void): void {
  useEffect(() => {
    const element = buttonRef.current;
    if (!open || element === null) {
      return undefined;
    }
    return listenForDismiss({ button: element, card: () => cardRef.current, close });
  }, [open, close, buttonRef, cardRef]);
}

/** Code review L3: a card the top layer refused, measured again for the panel. */
function useInPanel(
  buttonRef: RefObject<HTMLButtonElement | null>,
  setWanted: Dispatch<SetStateAction<OpenCard | null>>,
): () => void {
  return useCallback(() => {
    const button = buttonRef.current;
    if (button !== null) {
      const place = measureCard(button, 'panel');
      setWanted((current) => (current === null ? null : { ...current, place }));
    }
  }, [buttonRef, setWanted]);
}

/** The note card's state and the handlers of the note and the card (see the file comment). */
export function useNoteCard(
  refs: NoteCardRefs,
  blocked: boolean,
  onError: OnError,
): NoteCardControls {
  const { buttonRef } = refs;
  const [wanted, setWanted] = useState<OpenCard | null>(null);
  if (blocked && wanted !== null) {
    // The details opened: the card leaves for good, so it does not come back when they close.
    setWanted(null);
  }
  const card = blocked ? null : wanted;
  const opening = useTimer();
  const closing = useTimer();
  const close = useCallback(() => {
    opening.stop();
    closing.stop();
    setWanted(null);
  }, [opening, closing]);
  const show = (mode: CardMode) => {
    closing.stop();
    if (buttonRef.current !== null) {
      setWanted({ place: measureCard(buttonRef.current), mode });
    }
  };
  const { pin, closeHover } = modeChanges(setWanted, closing);
  useDismiss(card !== null, refs, close);
  const mode = card?.mode ?? null;
  const state = { mode, blocked, buttonRef, opening, closing, show, pin, close, closeHover };
  return {
    place: card?.place ?? null,
    toggle: useToggle(state, onError),
    ...useHover(state),
    inPanel: useInPanel(buttonRef, setWanted),
  };
}
