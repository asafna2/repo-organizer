// D63 (Details.dc.html): in the details of a repository the user has own forks of, where a fork's
// "Original" section would be: "Your fork", with each fork's name in mono bold, how it stands
// against this repository, and "Open the fork", which opens its details. A link only exists from
// a fork's status row (fork-links.ts), so every fork listed has been checked; a check GitHub could
// not compare says so, as the fork's own section does. Several forks are listed one by one. A
// fork's name is one box that never splits (WholeName.tsx).
import { useId, type ReactElement } from 'react';
import type { OwnForkRef } from '@/features/search/fork-links';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { WholeName } from '@/shared/ui/WholeName';
import { FORK_BUTTON, FORK_BUTTONS, FORK_SECTION } from './fork-classes';
import { forkStatusText } from './fork-text';

interface OwnForkProps {
  readonly fork: OwnForkRef;
  readonly onOpenRepo: ((id: number) => void) | undefined;
}

function OwnFork({ fork, onOpenRepo }: OwnForkProps): ReactElement {
  const { t } = useT();
  const nameId = useId();
  const { state, aheadBy, behindBy } = fork.forkStatus;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm">
        <WholeName id={nameId} name={fork.fullName} className="font-mono font-bold" />
      </p>
      <p className="font-bold">
        {state === null ? t('fork.uncompared') : forkStatusText(t, { state, aheadBy, behindBy })}
      </p>
      {onOpenRepo === undefined ? null : (
        <div className={FORK_BUTTONS}>
          <button
            type="button"
            className={FORK_BUTTON}
            aria-describedby={nameId}
            onClick={() => {
              onOpenRepo(fork.id);
            }}
          >
            {t('fork.openFork')}
          </button>
        </div>
      )}
    </div>
  );
}

export interface OwnForksSectionProps {
  readonly repo: RepoView;
  /** Opens a repository's details; without it, the forks are not offered. */
  readonly onOpenRepo?: (id: number) => void;
}

export function OwnForksSection({ repo, onOpenRepo }: OwnForksSectionProps): ReactElement | null {
  const { t } = useT();
  const heading = useId();
  if (repo.ownForks.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={heading} className={FORK_SECTION}>
      <h3 id={heading} className="font-display text-[19px] font-normal">
        {t('fork.yourFork')}
      </h3>
      {repo.ownForks.map((fork) => (
        <OwnFork key={fork.id} fork={fork} onOpenRepo={onOpenRepo} />
      ))}
    </section>
  );
}
