// T4.10 (its UI part), FR-14 (P4: read only): "Import GitHub Lists" in the folders part of the
// sidebar. The background reads the viewer's Lists once and makes a top-level folder for each
// (github-lists/lists-handlers.ts); nothing is written to GitHub. Gate G1 is open, so a token that
// cannot read Lists is a documented skip: the message says a classic token with the user scope is
// needed. Otherwise the counts of the import show; an error shows its message.
import { useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';

type Outcome =
  | { readonly kind: 'idle' | 'busy' }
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
  const { lists, foldersCreated: created, foldersReused: reused, itemsAdded: added } = data;
  return { kind: 'done', counts: { lists, created, reused, added } };
}

export function ListsImportAction(): ReactElement {
  const { t } = useT();
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });
  const busy = outcome.kind === 'busy';
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setOutcome({ kind: 'busy' });
          void importLists().then(setOutcome);
        }}
        className="min-h-11 cursor-pointer self-start text-start font-bold text-ink underline underline-offset-3 disabled:cursor-default disabled:text-ink3"
      >
        {t(busy ? 'lists.import.working' : 'lists.import.action')}
      </button>
      <p className="text-[12.5px] text-ink2">{t('lists.import.hint')}</p>
      {outcome.kind === 'error' ? (
        <p role="alert" className="text-[13px] font-bold text-danger">
          {t(outcome.key)}
        </p>
      ) : null}
      {outcome.kind === 'done' ? (
        <p role="status" className="text-[13px] font-bold">
          {t('lists.import.done', outcome.counts)}
        </p>
      ) : null}
    </div>
  );
}
