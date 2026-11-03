// T2.15, D52: one repository as a fixed-height index card. The strip carries the source and the
// flags, the body the description in its own direction, the bottom row the language and when it
// was starred or last updated. Phase 3 adds the tags and the note to the body and the number of
// links to the bottom row (T3.09, T3.19); folders and follow-ups join in later phases.
import { memo, type ReactElement } from 'react';
import { FolderChip } from '@/features/folders/FolderChip';
import { LinkCountChip } from '@/features/links/LinkCountChip';
import type { RepoView } from '@/features/search/repo-view';
import { TagBadge } from '@/features/tags/TagBadge';
import { useT } from '@/shared/i18n/use-t';
import { IndexCard } from '@/shared/ui/IndexCard';
import { RepoFlags, SourceIcons, StarCount, dateLine, ownerPrefix } from './repo-parts';

/** The tags and the note of the card, under the description. */
function CardUserData({ repo }: { readonly repo: RepoView }): ReactElement {
  const { t } = useT();
  return (
    <>
      {repo.tags.length === 0 ? null : (
        <ul aria-label={t('details.tags')} className="flex flex-wrap gap-1.5">
          {repo.tags.map((tag) => (
            <li key={tag.id} className="flex min-w-0">
              <TagBadge tag={tag} />
            </li>
          ))}
        </ul>
      )}
      {repo.note === null ? null : (
        <p dir="auto" className="line-clamp-2 text-sm leading-normal">
          <span className="font-extrabold">{t('card.note')}</span> <span>{repo.note}</span>
        </p>
      )}
    </>
  );
}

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
  const hasUserData = repo.tags.length > 0 || repo.note !== null;

  return (
    <IndexCard
      identifierPrefix={ownerPrefix(repo)}
      identifier={repo.name}
      current={current}
      strip={
        <>
          <FolderChip repo={repo} />
          <SourceIcons repo={repo} />
          <RepoFlags repo={repo} />
          <span className="ms-auto flex-none">
            <StarCount count={repo.stargazersCount} />
          </span>
        </>
      }
      footer={
        <>
          <LinkCountChip count={repo.linkCount} />
          {repo.language === null ? null : (
            <span className="truncate font-medium">{repo.language}</span>
          )}
          {when === null ? null : <span className="ms-auto truncate text-ink2">{when}</span>}
        </>
      }
    >
      <p
        dir="auto"
        className={`${hasUserData ? 'line-clamp-2' : 'line-clamp-4'} text-sm leading-[1.45] text-ink2`}
      >
        {repo.description ?? t('card.noDescription')}
      </p>
      <CardUserData repo={repo} />
    </IndexCard>
  );
});
