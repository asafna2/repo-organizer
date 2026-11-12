// The owner import in the dashboard, `#/owner-import/<login>` (T7.22, T7.23, FR-19; security
// review M3: only extension pages may preview, start, follow or undo an import, so the injected
// button on github.com only opens this route). The login is checked before anything is asked.
// An earlier import of this owner that is not undone shows first, with its progress and undo.
// Then the picker; "Preview" asks `owner/import` with nothing written; "Import" starts the batch,
// whose progress and undo follow. The picker's folder choice says whether the owner's folder is
// new or the existing one the import fills (D47), read live from the database.
import { useEffect, useState, type ReactElement } from 'react';
import { isGitHubLogin } from '@/features/inject/page-detect';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { sendMessage } from '@/shared/messaging/client';
import type {
  ImportChoiceInput,
  ImportPreviewView,
  ImportStatusView,
  OwnerRepoRow,
} from '@/shared/messaging/protocol-owners';
import { useNow } from '@/shared/time/use-now';
import { EMPTY_CHOICES, importItemsOf } from './import-choices';
import { ImportPreview } from './ImportPreview';
import { ImportProgress } from './ImportProgress';
import { OwnerPicker } from './OwnerPicker';
import { useOwnerFolderExists } from './use-owner-folder';
import { useOwnerListing } from './use-owner-listing';

export interface OwnerImportRouteProps {
  readonly login: string;
  /** Goes to a dashboard route (the token step, to change a token without Starring write). */
  readonly onNavigate: (route: string) => void;
  /** The shared database by default (the owner's folder is read from it). */
  readonly db?: RepoOrganizerDb;
}

type Step =
  | { readonly kind: 'pick' }
  | {
      readonly kind: 'preview';
      readonly preview: ImportPreviewView;
      readonly items: readonly ImportChoiceInput[];
    }
  | { readonly kind: 'status'; readonly status: ImportStatusView };

function Alert({ messageKey }: { readonly messageKey: MessageKey | null }) {
  const { t } = useT();
  return messageKey === null ? null : (
    <p role="alert" className="text-sm font-bold text-danger">
      {t(messageKey)}
    </p>
  );
}

/** The newest import of the owner that is not undone, read once. */
function useEarlierImport(login: string): ImportStatusView | null {
  const [status, setStatus] = useState<ImportStatusView | null>(null);
  useEffect(() => {
    let active = true;
    void sendMessage('owner/importStatus', { login }).then((answer) => {
      if (active && answer.success && answer.data.status?.state !== 'undone') {
        setStatus(answer.data.status);
      }
    });
    return () => {
      active = false;
    };
  }, [login]);
  return status;
}

function Head({ login }: { readonly login: string }): ReactElement {
  const { t } = useT();
  return (
    <header className="flex flex-col gap-2">
      <span className="text-[13px] font-extrabold tracking-[0.08em]">
        {t('ownerImport.kicker')}
      </span>
      <h1 className="font-display text-[34px] leading-tight font-normal">
        {t('ownerImport.title', { login })}
      </h1>
      <p className="max-w-[60em] text-ink2">{t('ownerImport.lede')}</p>
    </header>
  );
}

function useImportFlow(login: string) {
  const [step, setStep] = useState<Step>({ kind: 'pick' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const ask = (mode: 'preview' | 'start', items: readonly ImportChoiceInput[]): void => {
    setBusy(true);
    void sendMessage('owner/import', { login, mode, items }).then((answer) => {
      setBusy(false);
      if (!answer.success) {
        setError(answer.error);
        return;
      }
      setError(null);
      const { preview, status } = answer.data;
      setStep(status === null ? { kind: 'preview', preview, items } : { kind: 'status', status });
    });
  };
  return { step, setStep, busy, error, ask };
}

function Loading({ login }: { readonly login: string }): ReactElement {
  const { t } = useT();
  return <p className="text-sm text-ink2">{t('ownerImport.loading', { login })}</p>;
}

function PreviewStep(props: {
  readonly step: Extract<Step, { kind: 'preview' }>;
  readonly flow: ReturnType<typeof useImportFlow>;
  readonly now: number;
}): ReactElement {
  const { step, flow } = props;
  return (
    <>
      <ImportPreview
        preview={step.preview}
        count={step.items.length}
        now={props.now}
        busy={flow.busy}
        onConfirm={() => {
          flow.ask('start', step.items);
        }}
        onBack={() => {
          flow.setStep({ kind: 'pick' });
        }}
      />
      <Alert messageKey={flow.error} />
    </>
  );
}

function ImportFlow({ login, onNavigate, db }: OwnerImportRouteProps): ReactElement {
  const now = useNow();
  const [reload, setReload] = useState(0);
  const { listing, loadMore } = useOwnerListing(login, reload);
  const [choices, setChoices] = useState(EMPTY_CHOICES);
  const [showHidden, setShowHidden] = useState(false);
  const ownerFolderExists = useOwnerFolderExists(login, db);
  const flow = useImportFlow(login);
  const { step } = flow;
  const again = (): void => {
    setChoices(EMPTY_CHOICES);
    flow.setStep({ kind: 'pick' });
    setReload((count) => count + 1);
  };
  if (step.kind === 'status') {
    const { status } = step;
    return (
      <ImportProgress key={status.batchId} {...{ login, now }} initial={status} onAgain={again} />
    );
  }
  if (step.kind === 'preview') {
    return <PreviewStep step={step} flow={flow} now={now} />;
  }
  if (listing.kind !== 'ready') {
    return listing.kind === 'failed' ? (
      <Alert messageKey={listing.messageKey} />
    ) : (
      <Loading login={login} />
    );
  }
  const preview = (shown: readonly OwnerRepoRow[]): void => {
    flow.ask('preview', importItemsOf(choices, shown, listing.canWriteStars));
  };
  return (
    <>
      <OwnerPicker
        {...{ login, listing, choices, showHidden, ownerFolderExists, busy: flow.busy }}
        onChoicesChange={setChoices}
        onShowHiddenChange={setShowHidden}
        onPreview={preview}
        onLoadMore={loadMore}
        onChangeToken={() => {
          onNavigate('/onboarding/token');
        }}
      />
      <Alert messageKey={flow.error} />
    </>
  );
}

function ValidImport(props: OwnerImportRouteProps): ReactElement {
  const now = useNow();
  const earlier = useEarlierImport(props.login);
  return (
    <>
      {earlier === null ? null : (
        <ImportProgress
          key={earlier.batchId}
          {...{ login: props.login, now }}
          initial={earlier}
          earlier
        />
      )}
      <ImportFlow {...props} />
    </>
  );
}

export function OwnerImportRoute(props: OwnerImportRouteProps): ReactElement {
  const { t } = useT();
  if (!isGitHubLogin(props.login)) {
    return (
      <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-4 py-8">
        <p role="alert" className="font-bold text-danger">
          {t('ownerImport.invalid')}
        </p>
      </main>
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-4 py-8">
      <Head login={props.login} />
      <ValidImport {...props} />
    </main>
  );
}
