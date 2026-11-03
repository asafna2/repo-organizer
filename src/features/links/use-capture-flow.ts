// The steps of one capture (T7.17, T7.18): editing, saving, saved (with what was refused), undone.
// A save that no destination took stays in editing with the refusals shown. On the `#/capture`
// page a save that every destination took finishes the page after a short pause, so the status
// can be read first; a partial one stays, so the refusal can be read and the rest undone.
import { useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { saveCapture, undoCapture, type CaptureInput, type CaptureOutcome } from './capture-save';
import type { LinkOwner, LinkStore } from './link-store';

export type CapturePhase =
  | { readonly kind: 'editing'; readonly refused: CaptureOutcome['failed'] }
  | { readonly kind: 'saving' }
  | { readonly kind: 'saved'; readonly outcome: CaptureOutcome; readonly finishing: boolean }
  | { readonly kind: 'undone'; readonly error: MessageKey | null };

export interface CaptureFlowOptions {
  readonly store: LinkStore;
  readonly page: boolean;
  readonly onDone?: () => void;
  readonly finishDelayMs: number;
}

export interface CaptureFlow {
  readonly phase: CapturePhase;
  readonly save: (input: CaptureInput, targets: readonly LinkOwner[]) => void;
  readonly undo: () => void;
}

const EDITING: CapturePhase = { kind: 'editing', refused: [] };

function afterSave(outcome: CaptureOutcome, page: boolean): CapturePhase {
  if (outcome.saved.length === 0) {
    return { kind: 'editing', refused: outcome.failed };
  }
  return { kind: 'saved', outcome, finishing: page && outcome.failed.length === 0 };
}

export function useCaptureFlow(options: CaptureFlowOptions): CaptureFlow {
  const { store, page, onDone, finishDelayMs } = options;
  const [phase, setPhase] = useState<CapturePhase>(EDITING);
  const finishing = phase.kind === 'saved' && phase.finishing;

  useEffect(() => {
    if (!finishing) {
      return undefined;
    }
    const timer = setTimeout(() => onDone?.(), finishDelayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [finishing, finishDelayMs, onDone]);

  return {
    phase,
    save: (input, targets) => {
      setPhase({ kind: 'saving' });
      void saveCapture(store, input, targets).then((outcome) => {
        setPhase(afterSave(outcome, page));
      });
    },
    undo: () => {
      if (phase.kind !== 'saved') {
        return;
      }
      void undoCapture(store, phase.outcome.saved).then((result) => {
        setPhase({ kind: 'undone', error: result.success ? null : result.error });
      });
    },
  };
}
