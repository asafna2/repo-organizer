// T2.15, D52: one repository as a fixed-height index card. The strip carries the source and the
// flags, the body the description in its own direction, the bottom row the language and when it
// was starred or last updated. Phase 3 adds the tags and the note to the body and the number of
// links to the bottom row (T3.09, T3.19); Phase 4 the folder to the strip, and Phase 5 the
// follow-up date to the start of the bottom row (T5.07). D63: an own fork's card shows its own
// tags first, then its original's with a dashed border; the three places and the number of the
// others count both kinds.
import { memo, type ReactElement, type ReactNode } from 'react';
import { FolderChip } from '@/features/folders/FolderChip';
import { DueChip } from '@/features/follow-ups/DueChip';
import { ForkStatusChip } from '@/features/forks/ForkStatusChip';
import { LinkCountChip } from '@/features/links/LinkCountChip';
import type { RepoView } from '@/features/search/repo-view';
import { InheritedTagBadge, TagBadge } from '@/features/tags/TagBadge';
import { useT } from '@/shared/i18n/use-t';
import { useTextDirection } from '@/shared/text/use-text-direction';
import { IndexCard } from '@/shared/ui/IndexCard';
import { RepoFlags, SourceIcons, StarCount, dateLine, ownerPrefix } from './repo-parts';

/** The card shows this many tags; the details pane has them all. */
const CARD_TAGS = 3;

/**
 * The tags and the note of the card, under the description. Review L9: the tags keep to one row
 * (the first three and the number of the others), so they never push the note out of the card.
 */
function CardUserData({ repo }: { readonly repo: RepoView }): ReactElement {
  const { t } = useT();
  const noteDir = useTextDirection(repo.note ?? '');
  const own = repo.tags.slice(0, CARD_TAGS);
  const inherited = repo.inheritedTags.slice(0, CARD_TAGS - own.length);
  const parent = repo.forkStatus?.parentFullName ?? '';
  const hidden = repo.tags.length + repo.inheritedTags.length - CARD_TAGS;
  return (
    <>
      {own.length + inherited.length === 0 ? null : (
        <ul
          aria-label={t('details.tags')}
          className="flex flex-nowrap items-center gap-1.5 overflow-hidden"
        >
          {own.map((tag) => (
            <li key={tag.id} className="flex min-w-0">
              <TagBadge tag={tag} />
            </li>
          ))}
          {inherited.map((tag) => (
            <li key={tag.id} className="flex min-w-0">
              <InheritedTagBadge tag={tag} from={parent} />
            </li>
          ))}
          {hidden > 0 ? (
            <li className="flex-none text-[12.5px] font-bold text-ink2">
              <span aria-hidden="true">{t('card.moreTags.short', { count: hidden })}</span>
              <span className="sr-only">{t('card.moreTags', { count: hidden })}</span>
            </li>
          ) : null}
        </ul>
      )}
      {repo.note === null ? null : (
        <p dir={noteDir} className="line-clamp-2 text-sm leading-normal">
          {/* Code review L4: the label keeps its own direction, so its colon stays after it. */}
          <bdi className="font-extrabold">{t('card.note')}</bdi> <span>{repo.note}</span>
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
  /** Phase 6: part of the bulk selection; the strip takes the highlight (D50). */
  readonly selected?: boolean;
  /** Phase 6: what opens the strip, the select box of the bulk selection. */
  readonly lead?: ReactNode;
  /** Try-out 2026-11-12: open in the details pane, shown in the active state (IndexCard). */
  readonly active?: boolean;
}

export const RepoCard = memo(function RepoCard({
  repo,
  current = false,
  now,
  selected = false,
  lead,
  active = false,
}: RepoCardProps): ReactElement {
  const { t, locale } = useT();
  const when = dateLine(repo, now, t, locale);
  const hasUserData = repo.tags.length > 0 || repo.inheritedTags.length > 0 || repo.note !== null;

  return (
    <IndexCard
      identifierPrefix={ownerPrefix(repo)}
      identifier={repo.name}
      {...{ current, selected, active }}
      strip={
        <>
          {lead}
          <FolderChip repo={repo} />
          <SourceIcons repo={repo} />
          <RepoFlags repo={repo} />
          <ForkStatusChip repo={repo} />
          <span className="ms-auto flex-none">
            <StarCount count={repo.stargazersCount} />
          </span>
        </>
      }
      footer={
        <>
          <DueChip repo={repo} now={now} />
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
