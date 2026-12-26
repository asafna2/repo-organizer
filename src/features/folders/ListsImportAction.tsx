// T4.10 (its UI part), FR-14 (P4: read only): "Import GitHub Lists" in the folders part of the
// sidebar. The background reads the viewer's Lists once and makes a top-level folder for each
// (github-lists/lists-handlers.ts); nothing is written to GitHub. Gate G1 is open, so a token that
// cannot read Lists is a documented skip: the message says a classic token with the user scope is
// needed. Otherwise the counts of the import show; an error shows its message. Phase 4 review L5:
// one status region stays on the page (empty, it takes no room) and says the work, the outcome or
// the error, so screen readers announce each change; the button stays focusable while busy.
// Review L10: a read that finds no lists says so, not "imported 0 lists". D64, review U: in the
// new look's sidebar the action reads as a plain link (weight 500, no underline at rest).
import { useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';

type Outcome =
  | { readonly kind: 'idle' | 'busy' | 'none' }
  | { readonly kind: 'error'; readonly key: MessageKey }
  | {
      readonly kind: 'done';
      readonly counts: Readonly<Record<'lists' | 'created' | 'reused' | 'added', number>>;
    };

async function importLists(): Promise<Outcome> {
  const result = await sendMessage('lists/import', {});
  if (!result.success) {
    return { kind: 'error', key: result.error };
  }
  const data = result.data;
  if (data.status === 'skipped') {
    return { kind: 'error', key: data.messageKey };
  }
  if (data.lists === 0) {
    return { kind: 'none' };
  }
  const { lists, foldersCreated: created, foldersReused: reused, itemsAdded: added } = data;
  return { kind: 'done', counts: { lists, created, reused, added } };
}

function statusText(outcome: Outcome, t: ReturnType<typeof useT>['t']): string {
  switch (outcome.kind) {
    case 'busy':
      return t('lists.import.working');
    case 'none':
      return t('lists.import.none');
    case 'done':
      return t('lists.import.done', outcome.counts);
    case 'error':
      return t(outcome.key);
    default:
      return '';
  }
}

const ACTION = {
  original: 'font-bold underline',
  new: 'font-medium hover:underline',
} as const;

function regionStyle(outcome: Outcome): string {
  return outcome.kind === 'error' ? 'text-[13px] font-bold text-danger' : 'text-[13px] font-bold';
}

export function ListsImportAction({ variant }: { readonly variant?: 'new' }): ReactElement {
  const { t } = useT();
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });
  const busy = outcome.kind === 'busy';
  const status = statusText(outcome, t);
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-disabled={busy}
        onClick={() => {
          if (!busy) {
            setOutcome({ kind: 'busy' });
            void importLists().then(setOutcome);
          }
        }}
        className={`min-h-11 cursor-pointer self-start text-start text-ink underline-offset-3 aria-disabled:cursor-default aria-disabled:text-ink3 ${ACTION[variant ?? 'original']}`}
      >
        {t(busy ? 'lists.import.working' : 'lists.import.action')}
      </button>
      <p className="text-[12.5px] text-ink2">{t('lists.import.hint')}</p>
      <p role="status" className={status === '' ? 'sr-only' : regionStyle(outcome)}>
        {status}
      </p>
    </div>
  );
}
