// D64: a repository as a poster card of the new look (S01): its cover fills the card, the source,
// the folder and the star count sit on glass chips over it, and the facts on frosted glass at its
// foot: the owner and the name, the description, up to three tags (an own fork's original's ones
// dashed, D63) and one line with the language, the note and the one status that asks for a hand
// (a follow-up, a fork behind its original), else when it joined. An own fork shows its
// original's cover, mirrored. The grid lays a focusable button over the card (RepoGrid.tsx); the
// card itself takes no focus.
import { memo, type ReactElement, type ReactNode } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import { describeDue } from '@/features/follow-ups/due-label';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { forkStatusText } from '@/features/forks/fork-text';
import { isOwnFork } from '@/features/search/fork-links';
import type { RepoView } from '@/features/search/repo-view';
import { tagTone } from '@/features/tags/TagBadge';
import { dateLine } from '@/features/dashboard-ui/repo-parts';
import type { CardState } from '@/features/dashboard-ui/grid-props';
import { useT } from '@/shared/i18n/use-t';
import { Cover } from '../covers/Cover';
import { Icon, type IconName } from './icons';
import { languageColor, starCount, textDirection } from './poster-text';

/** The card shows this many tags, the last place taken by the number of the others. */
const CARD_TAGS = 3;

/** The design fits a name to the card: 28px, and 26px from 19 characters (parts.mjs fit()). */
const LONG_NAME = 19;

function nameClass(name: string): string {
  return name.length >= LONG_NAME ? 'rn-card-name rn-card-name-long' : 'rn-card-name';
}

function SourceChip({ repo }: { readonly repo: RepoView }): ReactElement | null {
  const { t } = useT();
  if (isOwnFork(repo)) {
    return (
      <span className="rn-glass">
        <Icon name="fork" size={15} />
        {t('card.ownFork')}
      </span>
    );
  }
  const source: readonly [IconName, Parameters<typeof t>[0]] | null = repo.sources.starred
    ? null
    : repo.sources.owned
      ? ['person', 'nav.mine']
      : ['bookmark', 'nav.saved'];
  if (source === null) {
    return null;
  }
  return (
    <span className="rn-glass rn-glass-round">
      <Icon name={source[0]} size={15} />
      <span className="sr-only">{t(source[1])}</span>
    </span>
  );
}

function FolderChip({ repo }: { readonly repo: RepoView }): ReactElement | null {
  const { tree, numbers } = useFolderInfo();
  const held = new Set(repo.folderIds);
  const firstId = [...numbers.keys()].find((id) => held.has(id));
  const folder = firstId === undefined ? undefined : tree.byId.get(firstId)?.folder;
  if (folder === undefined) {
    return null;
  }
  return (
    <span className="rn-glass rn-glass-folder">
      <Icon name="folder" size={15} />
      <bdi className="rn-truncate">{folder.name}</bdi>
    </span>
  );
}

function CardTags({ repo }: { readonly repo: RepoView }): ReactElement {
  const { t } = useT();
  const all = [
    ...repo.tags.map((tag) => ({ tag, inherited: false })),
    ...repo.inheritedTags.map((tag) => ({ tag, inherited: true })),
  ];
  if (all.length === 0) {
    return (
      <div className="rn-tags">
        <span className="rn-tag rn-tag-none">
          <Icon name="inbox" size={14} />
          {t('nav.unsorted')}
        </span>
      </div>
    );
  }
  const shown = all.length > CARD_TAGS ? CARD_TAGS - 1 : CARD_TAGS;
  const hidden = all.length - shown;
  const more = `+${String(hidden)}`;
  return (
    <ul className="rn-tags" aria-label={t('details.tags')}>
      {all.slice(0, shown).map(({ tag, inherited }) => (
        <li
          key={`${inherited ? 'from' : 'own'}-${tag.id}`}
          className={`rn-tag rn-tone-${tagTone(tag)}${inherited ? ' rn-tag-inherited' : ''}`}
        >
          {inherited ? <span className="sr-only">{t('tags.fromOriginal.prefix')}</span> : null}
          <bdi className="rn-truncate">{tag.name}</bdi>
        </li>
      ))}
      {hidden > 0 ? (
        <li className="rn-tag rn-tag-more">
          <span aria-hidden="true" className="rn-latin" dir="ltr">
            {more}
          </span>
          <span className="sr-only">{t('card.moreTags', { count: hidden })}</span>
        </li>
      ) : null}
    </ul>
  );
}

/** The one status of the card: a follow-up, a fork's standing, an original with your fork, or when. */
function Status({ repo, now }: { readonly repo: RepoView; readonly now: number }): ReactNode {
  const { t, locale } = useT();
  const { timeZone } = useFollowUpServices();
  if (repo.followUpAt !== null) {
    // Round 19: today's chip words, "Follow-up: today, 14:00"; only a late one takes the vermilion.
    // Round 25: the word is its own part; beside the details only the clock shows it (card.css).
    const { state, text } = describeDue(repo.followUpAt, { now, timeZone, t, locale });
    return (
      <span className={state === 'overdue' ? 'rn-meta-item rn-meta-due' : 'rn-meta-item'}>
        <Icon name="clock" size={15} />
        <span className="rn-truncate">
          <span className="rn-meta-word">{t('look.card.followUp')}</span> {text}
        </span>
      </span>
    );
  }
  const fork = repo.forkStatus;
  if (fork !== null && fork.state !== null && fork.behindBy > 0) {
    const { state, aheadBy, behindBy } = fork;
    return (
      <span className="rn-meta-item rn-meta-due">
        <Icon name="fork" size={15} />
        <span className="rn-truncate">{forkStatusText(t, { state, aheadBy, behindBy })}</span>
      </span>
    );
  }
  if (repo.ownForks.length > 0) {
    return (
      <span className="rn-meta-item">
        <Icon name="fork" size={15} />
        <span className="rn-truncate">{t('card.hasFork')}</span>
      </span>
    );
  }
  return (
    <span className="rn-meta-item">
      <span className="rn-truncate">{dateLine(repo, now, t, locale)}</span>
    </span>
  );
}

export interface PosterCardProps {
  readonly repo: RepoView;
  readonly now: number;
  readonly current?: boolean;
  readonly selected?: boolean;
  /** The select box of the bulk selection, in selection mode. */
  readonly lead?: ReactNode;
}

/**
 * The chips over the cover: the select box, where it comes from, its folder (not on the reminder
 * of today, S01) and its stars.
 */
export function CardChips(props: {
  readonly repo: RepoView;
  readonly lead: ReactNode;
  readonly folder?: boolean;
}): ReactElement {
  const { repo, lead, folder = true } = props;
  const { t } = useT();
  return (
    <div className="rn-card-chips">
      {lead}
      <SourceChip repo={repo} />
      {folder ? <FolderChip repo={repo} /> : null}
      <span className="rn-glass rn-chip-end">
        <Icon name="star" size={14} />
        <span className="rn-latin" aria-hidden="true">
          {starCount(repo.stargazersCount)}
        </span>
        <span className="sr-only">{t('look.card.stars', { count: repo.stargazersCount })}</span>
      </span>
    </div>
  );
}

/** Round 19: the owner's row shows on every card, so the names of one row line up. */
function CardTitle({ repo }: { readonly repo: RepoView }): ReactElement {
  const owner = repo.ownerLogin;
  return (
    <div className="rn-card-title">
      <span className="rn-card-owner" lang="en">
        <span className="rn-avatar" aria-hidden="true">
          {owner.slice(0, 1).toUpperCase()}
        </span>
        <bdi className="rn-truncate" dir="ltr">
          {owner}
        </bdi>
      </span>
      <span className={nameClass(repo.name)} lang="en" dir="ltr">
        {repo.name}
      </span>
    </div>
  );
}

/** The facts at the card's foot: the language, a note, and the one status. */
function CardMeta({ repo, now }: { readonly repo: RepoView; readonly now: number }) {
  const { t } = useT();
  return (
    <div className="rn-card-meta">
      {repo.language === null ? null : (
        <span className="rn-lang">
          <span className="rn-lang-ring" style={{ color: languageColor(repo.language) }} />
          <bdi>{repo.language}</bdi>
        </span>
      )}
      {repo.note === null ? null : (
        <span className="rn-meta-item">
          <Icon name="note" size={15} />
          <span className="sr-only">{t('look.card.note')}</span>
        </span>
      )}
      <span className="rn-meta-end">
        <Status repo={repo} now={now} />
      </span>
    </div>
  );
}

export const PosterCard = memo(function PosterCard(props: PosterCardProps): ReactElement {
  const { repo, now, current = false, selected = false } = props;
  const { t } = useT();
  const own = isOwnFork(repo);
  const cover = own ? (repo.forkStatus?.parentFullName ?? repo.fullName) : repo.fullName;
  const description = repo.description ?? t('card.noDescription');
  const classes = ['rn-card', current ? 'rn-card-current' : '', selected ? 'rn-card-selected' : ''];
  return (
    <article className={classes.join(' ').trim()}>
      <div className="rn-card-cover">
        <Cover fullName={cover} variant="card" mirror={own} />
      </div>
      <CardChips repo={repo} lead={props.lead} />
      <div className="rn-card-body">
        <CardTitle repo={repo} />
        <p className="rn-card-desc" dir={textDirection(description)}>
          {description}
        </p>
        <CardTags repo={repo} />
        <CardMeta repo={repo} now={now} />
      </div>
    </article>
  );
});

/** The grid's card renderer for the new look (RepoGrid's `renderCard`). */
export function renderPosterCard(repo: RepoView, state: CardState): ReactElement {
  return (
    <PosterCard
      repo={repo}
      now={state.now}
      current={state.current}
      selected={state.selected}
      lead={state.lead}
    />
  );
}
