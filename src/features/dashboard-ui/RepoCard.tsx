// T2.15, D52: one repository as a fixed-height index card. The strip carries the source and the
// flags, the body the description in its own direction, the bottom row the language and when it
// was starred or last updated. Tags, folders, notes, links and follow-ups join in later phases.
import { memo, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { IndexCard } from '@/shared/ui/IndexCard';
import { RepoFlags, SourceIcons, StarCount, dateLine, ownerPrefix } from './repo-parts';

export interface RepoCardProps {
  readonly repo: RepoView;
  /**
   * The card open in the details pane (`aria-current`); it has no highlight of its own. The grid
   * leaves it out: there the focusable button over the card is the current one (review M3).
   */
  readonly current?: boolean;
  /** The time the relative dates are measured from. */
  readonly now: number;
}

export const RepoCard = memo(function RepoCard({
  repo,
  current = false,
  now,
}: RepoCardProps): ReactElement {
  const { t, locale } = useT();
  const when = dateLine(repo, now, t, locale);

  return (
    <IndexCard
      identifierPrefix={ownerPrefix(repo)}
      identifier={repo.name}
      current={current}
      strip={
        <>
          <SourceIcons repo={repo} />
          <RepoFlags repo={repo} />
          <span className="ms-auto flex-none">
            <StarCount count={repo.stargazersCount} />
          </span>
        </>
      }
      footer={
        <>
          {repo.language === null ? null : (
            <span className="truncate font-medium">{repo.language}</span>
          )}
          {when === null ? null : <span className="ms-auto truncate text-ink2">{when}</span>}
        </>
      }
    >
      <p dir="auto" className="line-clamp-4 text-sm leading-[1.45] text-ink2">
        {repo.description ?? t('card.noDescription')}
      </p>
    </IndexCard>
  );
});
