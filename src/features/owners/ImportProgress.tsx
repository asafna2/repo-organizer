// The progress and the undo of an owner import (T7.22, T7.23, FR-19, PRD 3.8): the status from the
// background, read again every 1.5 seconds while stars are written, wait for the shared budget
// (with when the next one may start) or an undo runs, and left alone once done or undone. Undo
// is offered only when the background allows it; otherwise the reason shows (undoBlockedBy).
// UI review L3: a read still out skips the next tick (no answers out of order), Undo is sent once
// however often it is clicked, and "Import more" shows only where the card can start one.
import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { takeLostFocus } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';
import type { ImportStatusView } from '@/shared/messaging/protocol-owners';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { UndoImportDialog } from './UndoImportDialog';

export const IMPORT_POLL_MS = 1500;

export interface ImportProgressProps {
  readonly login: string;
  readonly initial: ImportStatusView;
  readonly now: number;
  /** Starts another import of the owner; without it the card offers none. */
  readonly onAgain?: (() => void) | undefined;
  /** An import made before this visit: named as earlier, with when it was made. */
  readonly earlier?: boolean;
}

const MOVING: ReadonlySet<ImportStatusView['state']> = new Set(['running', 'waiting', 'undoing']);

function useImportStatus(login: string, initial: ImportStatusView) {
  const [status, setStatus] = useState(initial);
  const [error, setError] = useState<MessageKey | null>(null);
  const moving = MOVING.has(status.state);
  const reading = useRef(false);
  const undoing = useRef(false);
  useEffect(() => {
    if (!moving) {
      return undefined;
    }
    const timer = setInterval(() => {
      if (reading.current) {
        return;
      }
      reading.current = true;
      void sendMessage('owner/importStatus', { login, batchId: status.batchId }).then((answer) => {
        reading.current = false;
        if (answer.success && answer.data.status !== null) {
          setStatus(answer.data.status);
        }
      });
    }, IMPORT_POLL_MS);
    return () => {
      clearInterval(timer);
    };
  }, [login, moving, status.batchId]);
  const undo = (): void => {
    if (undoing.current) {
      return;
    }
    undoing.current = true;
    void sendMessage('owner/undoImport', { login, batchId: status.batchId }).then((answer) => {
      undoing.current = false;
      if (answer.success) {
        setStatus(answer.data.status);
        setError(null);
      } else {
        setError(answer.error);
      }
    });
  };
  return { status, error, undo };
}

/**
 * Code review L9 (round 3): a confirmed undo takes the undo button away once its answer comes,
 * and the focus with it; the state line, which then says "Undone", takes the lost focus.
 */
function useFocusAfterUndo(canUndo: boolean) {
  const line = useRef<HTMLDivElement | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    if (!canUndo && pending.current) {
      pending.current = false;
      takeLostFocus(line.current);
    }
  }, [canUndo]);
  const arm = (): void => {
    pending.current = true;
  };
  return { line, arm };
}

interface StateLineProps {
  readonly status: ImportStatusView;
  readonly now: number;
  readonly lineRef: RefObject<HTMLDivElement | null>;
}

function StateLine({ status, now, lineRef }: StateLineProps) {
  const { t, locale } = useT();
  const when = (iso: string | null) =>
    iso === null ? '' : (formatRelativeTime(iso, now, locale) ?? '');
  const line =
    status.state === 'waiting'
      ? t('ownerImport.state.waiting', { time: when(status.nextWriteAt) })
      : t(`ownerImport.state.${status.state}`);
  return (
    <div
      ref={lineRef}
      role="status"
      tabIndex={-1}
      className="flex flex-col gap-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame"
    >
      <p className="font-bold">{line}</p>
      <p className="text-ink2">{t('ownerImport.counts', status.counts)}</p>
      {MOVING.has(status.state) && status.estimatedDoneAt !== null ? (
        <p className="text-ink2">
          {t('ownerImport.estimate', { time: when(status.estimatedDoneAt) })}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The card's heading. Data loss found in the user's testing (2026-11-08): an earlier import shows
 * above the picker of a new one, so it is named as earlier and says when it was made.
 */
function CardHead(props: ImportProgressProps & { readonly status: ImportStatusView }) {
  const { t, locale } = useT();
  const { login, earlier = false } = props;
  const made = formatRelativeTime(props.status.createdAt, props.now, locale) ?? '';
  return (
    <>
      <h2 className="font-display text-[19px] font-normal">
        {t(earlier ? 'ownerImport.earlierTitle' : 'ownerImport.statusTitle', { login })}
      </h2>
      {earlier ? (
        <p className="text-sm text-ink2">{t('ownerImport.earlierWhen', { time: made })}</p>
      ) : null}
    </>
  );
}

const EARLIER_CARD = 'flex flex-col gap-3 border-[1.5px] border-dashed border-frame bg-soft p-4';
const CARD = 'flex flex-col gap-3 border-[1.5px] border-frame bg-card p-4';

interface UndoControlProps {
  readonly login: string;
  readonly status: ImportStatusView;
  readonly undo: () => void;
}

/** "Undo this import…", which asks first (data loss found in the user's testing, 2026-11-08). */
function UndoControl({ login, status, undo }: UndoControlProps): ReactElement {
  const { t } = useT();
  const [asking, setAsking] = useState(false);
  const close = (): void => {
    setAsking(false);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAsking(true);
        }}
        className="inline-flex min-h-11 cursor-pointer items-center border-2 border-frame bg-bg px-4 font-bold text-ink"
      >
        {t('ownerImport.undoAsk')}
      </button>
      {asking ? (
        <UndoImportDialog
          login={login}
          status={status}
          onConfirm={() => {
            close();
            undo();
          }}
          onClose={close}
        />
      ) : null}
    </>
  );
}

export function ImportProgress(props: ImportProgressProps): ReactElement {
  const { t } = useT();
  const { status, error, undo } = useImportStatus(props.login, props.initial);
  const blocked = status.state === 'undone' ? null : status.undoBlockedBy;
  const afterUndo = useFocusAfterUndo(status.canUndo);
  const confirmed = (): void => {
    afterUndo.arm();
    undo();
  };
  return (
    <section className={props.earlier === true ? EARLIER_CARD : CARD}>
      <CardHead {...props} status={status} />
      <StateLine status={status} now={props.now} lineRef={afterUndo.line} />
      {blocked === null ? null : <p className="text-sm text-ink2">{t(blocked)}</p>}
      {error === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(error)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {status.canUndo ? (
          <UndoControl login={props.login} status={status} undo={confirmed} />
        ) : null}
        {MOVING.has(status.state) || props.onAgain === undefined ? null : (
          <button
            type="button"
            onClick={props.onAgain}
            className="inline-flex min-h-11 cursor-pointer items-center border-2 border-inv bg-inv px-4 font-bold text-inv"
          >
            {t('ownerImport.again', { login: props.login })}
          </button>
        )}
      </div>
    </section>
  );
}
