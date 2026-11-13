// D60 (2026-11-13, the user's choice B+D): the note card of the note row (RepoNoteRow.tsx). It
// opens on a trusted pointer that stays 250ms on the note, or on a click of the note (Enter and
// Space click a button). A click goes through useSeen, like every action of the closed panel: a
// refusal speaks in the status line and in Diagnostics. A hover does not: useSeen would speak on
// every pointerenter, so the hover asks `trust` and `refusal` itself and stays silent when either
// says no. Code review H1: the card remembers how it opened. A card the hover opened closes 200ms
// after the pointer left the note and the card, and a click on the note pins it (a person reaching
// the note and clicking it often takes more than 250ms); a card a click opened or pinned stays
// when the pointer leaves, and the next click closes it. Code review L1: leaving always starts the
// wait to close, which asks how the card opened only when it ends. The card cannot open while the
// details are open, and their opening closes it for good (not only while they are open). It also
// closes on what note-card-dismiss.ts listens for; a focus inside the closing card goes back to
// the note (RepoNoteCard.tsx). Touch has no hover: a tap is the click.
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

export interface NoteCard {
  /** Where the card is drawn; null while it is closed. */
  readonly place: CardPlace | null;
  /** The note's click: opens through the visibility gate, pins a hover's card, or closes. */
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

interface Handlers {
  readonly mode: CardMode | null;
  readonly blocked: boolean;
  readonly opening: Timer;
  readonly closing: Timer;
  readonly show: (mode: CardMode) => void;
  readonly pin: () => void;
  readonly close: () => void;
  /** Closes the card if a hover opened it, as it is when the wait to close ends. */
  readonly closeHover: () => void;
}

function useHandlers(state: Handlers, onError: OnError) {
  const { trust, refusal } = useInjectServices();
  const seen = useSeen('repo-page', onError);
  const trusted = useTrusted();
  const { mode, blocked, opening, closing, show, pin, close, closeHover } = state;
  const isMouse = (event: PointerEvent) => event.pointerType !== 'touch';
  const mayHover = (event: PointerEvent) =>
    mode === null && !blocked && trust(event.nativeEvent) && refusal(event.nativeEvent) === null;
  return {
    toggle: (event: SyntheticEvent) => {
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
    },
    enterNote: (event: PointerEvent) => {
      if (isMouse(event)) {
        closing.stop();
        if (mayHover(event)) {
          opening.start(HOVER_OPEN_MS, () => {
            show('hover');
          });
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
        closing.start(HOVER_CLOSE_MS, closeHover);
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
  const pin = () => {
    closing.stop();
    setWanted((current) => (current === null ? null : { ...current, mode: 'click' }));
  };
  const closeHover = () => {
    setWanted((current) => (current?.mode === 'hover' ? null : current));
  };
  const open = card !== null;
  useEffect(() => {
    const element = buttonRef.current;
    if (!open || element === null) {
      return undefined;
    }
    return listenForDismiss({ button: element, card: () => cardRef.current, close });
  }, [open, close, buttonRef, cardRef]);
  const state = {
    mode: card?.mode ?? null,
    blocked,
    opening,
    closing,
    show,
    pin,
    close,
    closeHover,
  };
  return { place: card?.place ?? null, ...useHandlers(state, onError) };
}
