// T3.25, FR-19: the saved state in the details pane. For a repository saved in the extension and
// not starred: a dashed notice and "star on GitHub" (PUT /user/starred). Without Starring write
// (auth.profile.canWriteStars, Gate G4 interim default) the button is disabled and one line says
// why, with a link to the token step. For a gone repository that is not saved: "save in the
// extension", which looks it up on GitHub and brings it back when it still exists. The outcome
// stays on screen after the repository's sources change under it.
import { useId, useState, type ReactElement } from 'react';
import { useLibraryServices, type LibraryServices } from '@/features/dashboard-ui/library-services';
import type { RepoView } from '@/features/search/repo-view';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { BookmarkIcon, StarIcon } from '@/shared/ui/icons';
import { saveRepoByName } from './save-by-name';
import { starSavedRepo, type ActionFailure } from './star-repo';

export interface StarActionProps {
  readonly repo: RepoView;
}

const BOX = 'flex flex-col items-start gap-2 border-[1.5px] border-dashed border-frame px-3 py-2.5';
const BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center gap-1.5 border-2 border-frame bg-bg px-3 font-bold text-ink disabled:cursor-default disabled:text-ink3';

type Phase = 'idle' | 'busy';

interface ActionProps {
  readonly repo: RepoView;
  readonly services: LibraryServices;
  readonly onDone: (message: MessageKey) => void;
}

function Failure({ failure }: { readonly failure: ActionFailure | null }): ReactElement | null {
  const { t } = useT();
  return failure === null ? null : (
    <p role="alert" className="text-sm font-bold text-danger">
      {t(failure.messageKey, failure.params)}
    </p>
  );
}

function useAction(
  run: () => Promise<{ readonly success: boolean; readonly error?: ActionFailure }>,
  onDone: () => void,
) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const start = (): void => {
    setPhase('busy');
    setFailure(null);
    void run().then((result) => {
      setPhase('idle');
      if (result.success) {
        onDone();
      } else {
        setFailure(result.error ?? null);
      }
    });
  };
  return { phase, failure, start };
}

function StarSaved({ repo, services, onDone }: ActionProps): ReactElement {
  const { t } = useT();
  const noteId = useId();
  const { stores, canWriteStars, github } = services;
  const action = useAction(
    () => starSavedRepo({ stores, rest: github.rest }, repo),
    () => {
      onDone('saved.starredNow');
    },
  );
  return (
    <div className={BOX}>
      <p className="text-sm">{t('saved.notice')}</p>
      <button
        type="button"
        onClick={action.start}
        disabled={!canWriteStars || action.phase === 'busy'}
        aria-describedby={canWriteStars ? undefined : noteId}
        className={BUTTON}
      >
        <StarIcon className="size-[15px]" />
        <span>{t(action.phase === 'busy' ? 'saved.starring' : 'saved.star')}</span>
      </button>
      {canWriteStars ? null : (
        <p id={noteId} className="text-sm">
          <span>{t('saved.noStarWrite')}</span>{' '}
          <a href="#/onboarding/token" className="font-bold underline underline-offset-3">
            {t('saved.permissions')}
          </a>
        </p>
      )}
      <Failure failure={action.failure} />
    </div>
  );
}

function SaveGone({ repo, services, onDone }: ActionProps): ReactElement {
  const { t } = useT();
  const { stores, github } = services;
  const action = useAction(
    () => saveRepoByName({ stores, graphql: github.graphql }, repo.fullName),
    () => {
      onDone('saved.savedNow');
    },
  );
  return (
    <div className={BOX}>
      <p className="text-sm">{t('saved.goneNotice')}</p>
      <button
        type="button"
        onClick={action.start}
        disabled={action.phase === 'busy'}
        className={BUTTON}
      >
        <BookmarkIcon className="size-[15px]" />
        <span>{t(action.phase === 'busy' ? 'saved.savingNow' : 'saved.save')}</span>
      </button>
      <Failure failure={action.failure} />
    </div>
  );
}

export function StarAction({ repo }: StarActionProps): ReactElement | null {
  const { t } = useT();
  const services = useLibraryServices();
  const [done, setDone] = useState<MessageKey | null>(null);
  if (done !== null) {
    return <p role="status">{t(done)}</p>;
  }
  if (repo.sources.saved && !repo.sources.starred) {
    return <StarSaved repo={repo} services={services} onDone={setDone} />;
  }
  if (repo.status === 'gone' && !repo.sources.saved) {
    return <SaveGone repo={repo} services={services} onDone={setDone} />;
  }
  return null;
}
