// Pieces that the index card, the compact row and the details pane share: the owner prefix, the
// source icons, the flags, the star count and the date line. Text comes from i18n; names and
// counts from GitHub are shown as data (in a bdi when they are names). D63: the flags tell the
// user's own fork ("Your fork") from any other fork, and mark a repository they have an own fork
// of ("You have a fork").
import { memo, type ReactElement } from 'react';
import { SavedBadge } from '@/features/saved/SavedBadge';
import { isOwnFork } from '@/features/search/fork-links';
import type { RepoView } from '@/features/search/repo-view';
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { PersonIcon, StarIcon } from '@/shared/ui/icons';
import { formatRelativeTime } from '@/shared/time/relative-time';

const COMPACT: Readonly<Record<Locale, Intl.NumberFormat>> = {
  he: new Intl.NumberFormat('he', { notation: 'compact', maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }),
};

/** `owner/` of `owner/name`, as the card shows it above the name. */
export function ownerPrefix(repo: RepoView): string {
  return repo.fullName.slice(0, repo.fullName.length - repo.name.length);
}

/** "Starred 4 days ago" for a starred repo, else "Updated 3 hours ago"; null without a date. */
export function dateLine(repo: RepoView, now: number, t: Translate, locale: Locale): string | null {
  const starred = repo.sources.starred && repo.starredAt !== null;
  const iso = starred ? repo.starredAt : repo.pushedAt;
  const when = iso === null ? null : formatRelativeTime(iso, now, locale);
  if (when === null) {
    return null;
  }
  return t(starred ? 'card.starredWhen' : 'card.pushedWhen', { when });
}

export const SourceIcons = memo(function SourceIcons({
  repo,
  className = 'size-4',
}: {
  readonly repo: RepoView;
  readonly className?: string;
}): ReactElement {
  const { t } = useT();
  return (
    <>
      {repo.sources.starred ? (
        <StarIcon filled label={t('card.starred')} className={className} />
      ) : null}
      {repo.sources.owned ? <PersonIcon label={t('card.owned')} className={className} /> : null}
      {repo.sources.saved ? <SavedBadge className={className} /> : null}
    </>
  );
});

const FLAG =
  'inline-flex h-5 flex-none items-center border border-current px-1.5 text-[11.5px] font-bold';

export const RepoFlags = memo(function RepoFlags({
  repo,
}: {
  readonly repo: RepoView;
}): ReactElement {
  const { t } = useT();
  return (
    <>
      {repo.isFork ? (
        <span className={FLAG}>{t(isOwnFork(repo) ? 'card.ownFork' : 'card.fork')}</span>
      ) : null}
      {repo.ownForks.length > 0 ? <span className={FLAG}>{t('card.hasFork')}</span> : null}
      {repo.isPrivate ? <span className={FLAG}>{t('card.private')}</span> : null}
      {repo.isArchived ? <span className={FLAG}>{t('card.archived')}</span> : null}
      {repo.status === 'gone' ? <span className={FLAG}>{t('card.gone')}</span> : null}
    </>
  );
});

/** The star count: compact for the eye ("3.6K"), in full for assistive technology. */
export const StarCount = memo(function StarCount({
  count,
}: {
  readonly count: number;
}): ReactElement {
  const { t, locale } = useT();
  return (
    <span className="inline-flex flex-none items-center gap-1 font-mono text-[13px] font-bold">
      <StarIcon className="size-3.5" />
      <bdi aria-hidden="true">{COMPACT[locale].format(count)}</bdi>
      <span className="sr-only">{t('card.stars', { count })}</span>
    </span>
  );
});
