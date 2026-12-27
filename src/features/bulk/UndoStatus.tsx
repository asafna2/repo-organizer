// The status after a bulk action (T6.08, D21): what the action did with "Undo" (the way to the
// undo history is the bulk area's own link), what an undo put back (and what it left because it
// was edited since), or why an action or an undo failed. It is a persistent status region, so a
// screen reader hears each outcome, and it stays after the selection is cleared.
import { useState, type ReactElement } from 'react';
import type { UndoLabel } from '@/shared/db/undo-types';
import { useT } from '@/shared/i18n/use-t';
import { undoLabelText } from './plan-text';

/** An entry the status can undo. */
export interface UndoRef {
  readonly entryId: string;
  readonly label: UndoLabel;
}

/** One line of the status after a run on GitHub; `danger` for a refusal or a stop. */
export interface OutcomeLine {
  readonly text: string;
  readonly danger: boolean;
}

export type BulkOutcome =
  | { readonly kind: 'applied'; readonly entryId: string; readonly label: UndoLabel }
  | { readonly kind: 'nothing' }
  | { readonly kind: 'undone'; readonly restored: number; readonly stale: number }
  | { readonly kind: 'error'; readonly message: string }
  /** A run on GitHub that did not go through as asked (review M1), with Undo while it can. */
  | { readonly kind: 'ran'; readonly lines: readonly OutcomeLine[]; readonly undo: UndoRef | null };

/** The route of the undo history. */
export const HISTORY_ROUTE = '/history';

const BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-3 font-bold text-ink';

/** Undoes an entry: a local undo settles when it is written; a run on GitHub when it starts. */
export type UndoHandler = (entryId: string, label: UndoLabel) => Promise<void> | void;

/** Undo, disabled until its undo settled, so a double click undoes once (review L2). */
function UndoButton(props: { readonly undo: UndoRef; readonly onUndo: UndoHandler }) {
  const { t } = useT();
  const [pending, setPending] = useState(false);
  const { entryId, label } = props.undo;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        setPending(true);
        void Promise.resolve(props.onUndo(entryId, label)).finally(() => {
          setPending(false);
        });
      }}
      className={`${BUTTON} disabled:cursor-default disabled:opacity-60`}
    >
      {t('bulk.undo')}
    </button>
  );
}

/** What the status says of one outcome; the head of a tag's view says a merge with it (round 29). */
export function UndoOutcome(props: {
  readonly outcome: BulkOutcome;
  readonly onUndo: UndoHandler;
}): ReactElement {
  const { t } = useT();
  const { outcome } = props;
  switch (outcome.kind) {
    case 'applied':
      return (
        <>
          <span className="font-bold">{undoLabelText(outcome.label, t)}</span>
          <UndoButton undo={outcome} onUndo={props.onUndo} />
        </>
      );
    case 'nothing':
      return <span>{t('bulk.done.nothing')}</span>;
    case 'undone':
      return (
        <span>
          <span>{t('bulk.undone', { count: outcome.restored })}</span>
          {outcome.stale === 0 ? null : (
            <span className="ms-1">{t('bulk.undone.stale', { count: outcome.stale })}</span>
          )}
        </span>
      );
    case 'error':
      return <span className="font-bold text-danger">{outcome.message}</span>;
    case 'ran':
      return <RanContent outcome={outcome} onUndo={props.onUndo} />;
  }
}

/** A run on GitHub that did not go through as asked: its lines, and Undo while it can (M1). */
function RanContent(props: {
  readonly outcome: Extract<BulkOutcome, { kind: 'ran' }>;
  readonly onUndo: UndoHandler;
}): ReactElement {
  const { lines, undo } = props.outcome;
  return (
    <>
      <span className="flex flex-col">
        {lines.map((line, index) => (
          <span key={index} className={line.danger ? 'font-bold text-danger' : undefined}>
            {line.text}
          </span>
        ))}
      </span>
      {undo === null ? null : <UndoButton undo={undo} onUndo={props.onUndo} />}
    </>
  );
}

export function UndoStatus(props: {
  readonly outcome: BulkOutcome | null;
  readonly onUndo: UndoHandler;
}): ReactElement {
  return (
    <div role="status" data-bulk-status="" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {props.outcome === null ? null : (
        <UndoOutcome outcome={props.outcome} onUndo={props.onUndo} />
      )}
    </div>
  );
}
