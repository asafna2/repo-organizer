// D60 (2026-11-13, the user's choice B+D): the note card of the note row (RepoNoteRow.tsx). It
// opens on a trusted pointer that stays 250ms on the note, or on a click of the note (Enter and
// Space click a button), and a second click closes it. A click goes through useSeen, like every
// action of the closed panel: a refusal speaks in the status line and in Diagnostics. A hover
// does not: useSeen would speak on every pointerenter, so the hover asks `trust` and `refusal`
// itself and stays silent when either says no. The card cannot open while the details are open,
// and their opening closes it for good (not only while they are open). It closes when the pointer
// has left the note and the card for 200ms, and on what note-card-dismiss.ts listens for; a focus
// inside the closing card goes back to the note. Touch has no hover: a tap is the click.
import {
  useCallback,
  useEffect,
  useState,
  type PointerEvent,
  type RefObject,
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

/** The note button and the card, which the row draws; the hook reads them outside render only. */
export interface NoteCardRefs {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly cardRef: RefObject<HTMLDivElement | null>;
}

export interface NoteCard {
  /** Where the card is drawn; null while it is closed. */
  readonly place: CardPlace | null;
  /** The note's click: opens through the visibility gate, or closes. */
  readonly toggle: (event: SyntheticEvent) => void;
  readonly enterNote: (event: PointerEvent) => void;
  readonly enterCard: (event: PointerEvent) => void;
  /** The pointer left the note or the card. */
  readonly leave: (event: PointerEvent) => void;
}

interface Timer {
  readonly start: (ms: number, run: () => void) => void;
  readonly stop: () => void;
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
  return { start, stop };
}

/** A timer of the component that stops when the component leaves. */
function useTimer(): Timer {
  const [timer] = useState(createTimer);
  useEffect(() => timer.stop, [timer]);
  return timer;
}

/** Gives the focus back to the note when it is inside the card that closes. */
function keepFocus(card: HTMLElement | null, button: HTMLElement | null): void {
  const root = card?.getRootNode();
  const active = root instanceof Document || root instanceof ShadowRoot ? root.activeElement : null;
  if (card !== null && active !== null && card.contains(active)) {
    button?.focus();
  }
}

interface Handlers {
  readonly open: boolean;
  readonly blocked: boolean;
  readonly opening: Timer;
  readonly closing: Timer;
  readonly show: () => void;
  readonly close: () => void;
}

function useHandlers(state: Handlers, onError: OnError) {
  const { trust, refusal } = useInjectServices();
  const seen = useSeen('repo-page', onError);
  const trusted = useTrusted();
  const { open, blocked, opening, closing, show, close } = state;
  const isMouse = (event: PointerEvent) => event.pointerType !== 'touch';
  const mayHover = (event: PointerEvent) =>
    !open && !blocked && trust(event.nativeEvent) && refusal(event.nativeEvent) === null;
  return {
    toggle: (event: SyntheticEvent) => {
      opening.stop();
      if (open) {
        if (trusted(event)) {
          close();
        }
      } else if (!blocked && seen(event)) {
        // Code review L8 (round 3), as for "Show details": an earlier refusal leaves with this.
        onError(null);
        show();
      }
    },
    enterNote: (event: PointerEvent) => {
      if (isMouse(event)) {
        closing.stop();
        if (mayHover(event)) {
          opening.start(HOVER_OPEN_MS, show);
        }
      }
    },
    enterCard: (event: PointerEvent) => {
      if (isMouse(event)) {
        closing.stop();
      }
    },
    leave: (event: PointerEvent) => {
      if (isMouse(event)) {
        opening.stop();
        if (open) {
          closing.start(HOVER_CLOSE_MS, close);
        }
      }
    },
  };
}

/** The note card's state and the handlers of the note and the card (see the file comment). */
export function useNoteCard(
  { buttonRef, cardRef }: NoteCardRefs,
  blocked: boolean,
  onError: OnError,
): NoteCard {
  const [wanted, setWanted] = useState<CardPlace | null>(null);
  if (blocked && wanted !== null) {
    // The details opened: the card leaves for good, so it does not come back when they close.
    setWanted(null);
  }
  const place = blocked ? null : wanted;
  const opening = useTimer();
  const closing = useTimer();
  const close = useCallback(() => {
    opening.stop();
    closing.stop();
    keepFocus(cardRef.current, buttonRef.current);
    setWanted(null);
  }, [opening, closing, cardRef, buttonRef]);
  const show = () => {
    closing.stop();
    if (buttonRef.current !== null) {
      setWanted(measureCard(buttonRef.current));
    }
  };
  const open = place !== null;
  useEffect(() => {
    const element = buttonRef.current;
    if (!open || element === null) {
      return undefined;
    }
    return listenForDismiss({ button: element, card: () => cardRef.current, close });
  }, [open, close, buttonRef, cardRef]);
  const state = { open, blocked, opening, closing, show, close };
  return { place, ...useHandlers(state, onError) };
}
