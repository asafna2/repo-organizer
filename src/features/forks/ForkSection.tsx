// Round 3, the user's item 17 (T11.06 brought forward): the upstream of an own fork in its details
// pane: which repository it was forked from, how it stands ("Behind by 3 commits"), when GitHub
// was last asked (at most daily, with the full sync), and "Check now" for this fork. Before the
// first check it says so; a check GitHub could not compare (no parent, a missing branch, no
// common history) says that. A repository that is not an own fork shows nothing. D63
// (Details.dc.html): the section is "Original", the name is in mono bold, and when the original
// is among the views, "Open the original" after "Check now" opens its details. The name stays
// whole in its sentence (WholeName.tsx).
import { useId, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { RichMessage } from '@/shared/i18n/RichMessage';
import { useT } from '@/shared/i18n/use-t';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { WholeName } from '@/shared/ui/WholeName';
import { CheckForksButton } from './CheckForksButton';
import { FORK_BUTTON, FORK_BUTTONS, FORK_SECTION } from './fork-classes';
import { forkStatusText } from './fork-text';

function StatusLines({ repo, now }: { readonly repo: RepoView; readonly now: number }) {
  const { t, locale } = useT();
  const status = repo.forkStatus;
  if (status === null) {
    return <p className="font-bold">{t('fork.never')}</p>;
  }
  const { state, aheadBy, behindBy } = status;
  const when = formatRelativeTime(status.checkedAt, now, locale) ?? '';
  return (
    <>
      {status.parentFullName === null ? null : (
        <p className="text-sm">
          <RichMessage
            text={t('fork.of')}
            slots={{
              parent: <WholeName name={status.parentFullName} className="font-mono font-bold" />,
            }}
          />
        </p>
      )}
      <p className="font-bold">
        {state === null ? t('fork.uncompared') : forkStatusText(t, { state, aheadBy, behindBy })}
      </p>
      <p className="text-sm text-ink2">{t('fork.checked', { time: when })}</p>
    </>
  );
}

export interface ForkSectionProps {
  readonly repo: RepoView;
  readonly now: number;
  /** D63: opens a repository's details; without it, the original is not offered. */
  readonly onOpenRepo?: (id: number) => void;
}

export function ForkSection({ repo, now, onOpenRepo }: ForkSectionProps): ReactElement | null {
  const { t } = useT();
  const heading = useId();
  if (!repo.isFork || !repo.sources.owned) {
    return null;
  }
  const { originalId } = repo;
  const open =
    originalId === null || onOpenRepo === undefined ? null : (
      <button
        type="button"
        className={FORK_BUTTON}
        onClick={() => {
          onOpenRepo(originalId);
        }}
      >
        {t('fork.openOriginal')}
      </button>
    );
  return (
    <section aria-labelledby={heading} className={FORK_SECTION}>
      <h3 id={heading} className="font-display text-[19px] font-normal">
        {t('fork.title')}
      </h3>
      <StatusLines repo={repo} now={now} />
      <CheckForksButton
        repoId={repo.id}
        labelKey="fork.checkNow"
        className={FORK_BUTTON}
        beside={open}
        rowClassName={FORK_BUTTONS}
      />
    </section>
  );
}
