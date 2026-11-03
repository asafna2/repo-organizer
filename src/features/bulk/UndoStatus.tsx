// The status after a bulk action (T6.08, D21): what the action did with "Undo" and the way to the
// undo history, what an undo put back (and what it left because it was edited since), or why an
// action or an undo failed. It is a persistent status region, so a screen reader hears each
// outcome, and it stays after the selection is cleared.
import type { ReactElement } from 'react';
import type { UndoLabel } from '@/shared/db/undo-types';
import { useT } from '@/shared/i18n/use-t';
import { undoLabelText } from './plan-text';

export type BulkOutcome =
  | { readonly kind: 'applied'; readonly entryId: string; readonly label: UndoLabel }
  | { readonly kind: 'nothing' }
  | { readonly kind: 'undone'; readonly restored: number; readonly stale: number }
  | { readonly kind: 'error'; readonly message: string };

/** The route of the undo history. */
export const HISTORY_ROUTE = '/history';

const LINK = 'inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4';
const BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-3 font-bold text-ink';

function Content(props: {
  readonly outcome: BulkOutcome;
  readonly onUndo: (entryId: string, label: UndoLabel) => void;
  readonly showHistory: boolean;
}): ReactElement {
  const { t } = useT();
  const { outcome } = props;
  switch (outcome.kind) {
    case 'applied':
      return (
        <>
          <span className="font-bold">{undoLabelText(outcome.label, t)}</span>
          <button
            type="button"
            onClick={() => {
              props.onUndo(outcome.entryId, outcome.label);
            }}
            className={BUTTON}
          >
            {t('bulk.undo')}
          </button>
          <a href={`#${HISTORY_ROUTE}`} className={LINK}>
            {t('bulk.undo.history')}
          </a>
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
  }
}

export function UndoStatus(props: {
  readonly outcome: BulkOutcome | null;
  readonly onUndo: (entryId: string, label: UndoLabel) => void;
  /** False where the undo history route is not on the page (the options page). */
  readonly showHistory?: boolean;
}): ReactElement {
  return (
    <div role="status" data-bulk-status="" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {props.outcome === null ? null : (
        <Content
          outcome={props.outcome}
          onUndo={props.onUndo}
          showHistory={props.showHistory ?? true}
        />
      )}
    </div>
  );
}
