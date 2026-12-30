// The saved state of the repository on its page (T7.24, FR-19): on a page of a repository that is
// not in the library, "Save in extension" (`saved/add`, which spends the token: trusted events
// only); on a repository saved in the extension, the saved mark. Security review M3: ending the
// saved state happens in the dashboard, so the button here only opens `#/repo/<owner>/<name>`.
// UI security review L-2: "Save in extension" acts only on a host the person can see. D65: in the
// details it is the panel's main action, light blue as in the head.
import { useState, type ReactElement, type SyntheticEvent } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { BookmarkIcon } from '@/shared/ui/icons';
import { repoRoute } from './content-routes';
import { useInjectServices, useSeen, useTrusted } from './inject-services';
import { SavedMark } from './SummaryParts';

export interface RepoPageSavedProps {
  readonly fullName: string;
  /** Whether the repository is in the library at all. */
  readonly inLibrary: boolean;
  /** Whether it is saved in the extension (FR-19). */
  readonly saved: boolean;
  /** After a save: the page asks for the repository's summary again. */
  readonly onChanged: () => void;
}

/** A quiet status line for the answer of a request; empty while all is well. */
export function useRequestStatus() {
  const [error, setError] = useState<MessageKey | null>(null);
  const { t } = useT();
  const status = (
    <span role="status" className="ro-error">
      {error === null ? null : t(error)}
    </span>
  );
  return { status, setError };
}

/**
 * "Save in extension" (`saved/add`, which spends the token): from a trusted click on a piece in
 * sight only (UI security review L-2); `onError` says why it was refused or failed. D59: the head
 * of the panel of a repository outside the library uses it too.
 */
export function useSaveInExtension(
  fullName: string,
  onSaved: () => void,
  onError: (error: MessageKey | null) => void,
): (event: SyntheticEvent) => Promise<void> {
  const { send } = useInjectServices();
  const seen = useSeen('repo-page', onError);
  return async (event) => {
    if (seen(event)) {
      const answer = await send('saved/add', { fullName });
      onError(answer.success ? null : answer.error);
      if (answer.success) {
        onSaved();
      }
    }
  };
}

function SaveInExtension({ fullName, onChanged }: RepoPageSavedProps): ReactElement {
  const { t } = useT();
  const { status, setError } = useRequestStatus();
  const save = useSaveInExtension(fullName, onChanged, setError);
  return (
    <div className="ro-line">
      <span className="ro-muted">{t('inject.panel.notInLibrary')}</span>
      <button
        type="button"
        className="ro-btn"
        data-variant="primary"
        onClick={(event) => void save(event)}
      >
        <BookmarkIcon className="ro-icon" />
        {t('inject.saved.add')}
      </button>
      {status}
    </div>
  );
}

function SavedLine({ fullName }: RepoPageSavedProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const { status, setError } = useRequestStatus();
  const remove = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      const answer = await send('dashboard/open', { route: repoRoute(fullName) });
      setError(answer.success ? null : answer.error);
    }
  };
  return (
    <div className="ro-line">
      <SavedMark />
      <button
        type="button"
        className="ro-btn"
        data-variant="link"
        onClick={(event) => void remove(event)}
      >
        {t('inject.saved.remove')}
      </button>
      {status}
    </div>
  );
}

export function RepoPageSaved(props: RepoPageSavedProps): ReactElement | null {
  if (!props.inLibrary) {
    return <SaveInExtension {...props} />;
  }
  return props.saved ? <SavedLine {...props} /> : null;
}
