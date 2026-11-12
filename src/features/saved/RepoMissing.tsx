// The repository route `#/repo/<owner>/<name>` for a repository the library does not have
// (security review M3: the injected UI sends the user here; FR-19): it says so and offers
// "Save in extension", which looks the repository up on GitHub and saves it like the sidebar's
// "add by name" (save-by-name.ts); the saved repository then opens in the details pane.
import { useId, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { saveRepoByName } from './save-by-name';
import type { ActionFailure } from './star-repo';

export interface RepoMissingProps {
  readonly fullName: string;
  /**
   * Opens the details of the repository once it is in the library, with how it got there
   * (try-out 2026-11-12: the details say it was just saved).
   */
  readonly onSaved: (repoId: number, notice: SavedMark) => void;
}

type State =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'failed'; readonly failure: ActionFailure };

const PANE =
  'flex w-full flex-col gap-3 border-s-2 border-frame p-6 min-[1150px]:w-auto ' +
  'min-[1150px]:flex-[1_1_360px]';

export function RepoMissing({ fullName, onSaved }: RepoMissingProps): ReactElement {
  const { t } = useT();
  const heading = useId();
  const { stores, github } = useLibraryServices();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const save = (): void => {
    setState({ kind: 'busy' });
    void saveRepoByName({ stores, graphql: github.graphql }, fullName).then((result) => {
      if (result.success) {
        setState({ kind: 'idle' });
        onSaved(result.data.repoId, result.data.kind === 'saved' ? 'new' : 'exists');
      } else {
        setState({ kind: 'failed', failure: result.error });
      }
    });
  };
  return (
    <aside aria-labelledby={heading} className={PANE}>
      <h2 id={heading} className="font-display text-[19px] font-normal [overflow-wrap:anywhere]">
        {t('repoRoute.missing', { name: fullName })}
      </h2>
      <p className="text-sm text-ink2">{t('repoRoute.missingBody')}</p>
      <button
        type="button"
        disabled={state.kind === 'busy'}
        onClick={save}
        className="inline-flex min-h-11 cursor-pointer items-center self-start border-2 border-inv bg-inv px-4 font-bold text-inv disabled:cursor-wait"
      >
        {t(state.kind === 'busy' ? 'repoRoute.saving' : 'repoRoute.save')}
      </button>
      {state.kind === 'failed' ? (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(state.failure.messageKey, state.failure.params)}
        </p>
      ) : null}
    </aside>
  );
}
