// The details pane of the open repository (Main.dc.html): its source and flags, the name, the
// description in its own direction, the facts, the topics and a link to GitHub. Later phases add
// their sections below the facts: tags and the note (P3), links (P3), follow-ups (P5) and
// folders (P4). The link URL passed the record schema (http or https only).
import type { ReactElement, ReactNode } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { CloseIcon, ExternalIcon } from '@/shared/ui/icons';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { RepoFlags, SourceIcons, ownerPrefix } from './repo-parts';

export interface RepoDetailsProps {
  readonly repo: RepoView;
  readonly now: number;
  readonly onClose: () => void;
}

function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col bg-bg px-3 py-2">
      <dt className="text-xs text-ink3">{label}</dt>
      <dd className="text-sm font-bold">{children}</dd>
    </div>
  );
}

function Facts({ repo, now }: { readonly repo: RepoView; readonly now: number }): ReactElement {
  const { t, locale } = useT();
  const when = (iso: string | null) =>
    (iso === null ? null : formatRelativeTime(iso, now, locale)) ?? t('common.none');
  return (
    <dl className="grid grid-cols-2 gap-px border-[1.5px] border-frame bg-line">
      <Fact label={t('details.language')}>{repo.language ?? t('common.none')}</Fact>
      <Fact label={t('details.stars')}>{repo.stargazersCount.toLocaleString(locale)}</Fact>
      <Fact label={t('details.starred')}>{when(repo.starredAt)}</Fact>
      <Fact label={t('details.pushed')}>{when(repo.pushedAt)}</Fact>
    </dl>
  );
}

function TopBar({ repo, onClose }: Omit<RepoDetailsProps, 'now'>): ReactElement {
  const { t } = useT();
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceIcons repo={repo} />
        <RepoFlags repo={repo} />
      </div>
      <button
        type="button"
        onClick={onClose}
        className="inline-flex size-11 cursor-pointer items-center justify-center text-ink"
      >
        <CloseIcon />
        <span className="sr-only">{t('details.close')}</span>
      </button>
    </div>
  );
}

export function RepoDetails({ repo, now, onClose }: RepoDetailsProps): ReactElement {
  const { t } = useT();
  return (
    <aside
      aria-label={t('details.label')}
      className="flex min-w-0 flex-[1_1_360px] flex-col gap-3 border-s-2 border-frame bg-bg p-6"
    >
      <TopBar repo={repo} onClose={onClose} />
      <h2 className="font-normal">
        <bdi
          dir="ltr"
          className="block font-mono [overflow-wrap:anywhere] [text-align:match-parent]"
        >
          <span className="block text-sm text-ink2">{ownerPrefix(repo)}</span>
          <span className="block text-[22px] font-bold">{repo.name}</span>
        </bdi>
      </h2>
      <p dir="auto" className="leading-[1.5] text-ink2">
        {repo.description ?? t('card.noDescription')}
      </p>
      <Facts repo={repo} now={now} />
      {repo.topics.length === 0 ? null : (
        <p className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-[12.5px] text-ink2">
          <span className="sr-only">{t('details.topics')}</span>
          {repo.topics.map((topic) => (
            <bdi key={topic}>{topic}</bdi>
          ))}
        </p>
      )}
      <a
        href={repo.htmlUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 self-start bg-inv px-4 font-bold text-inv"
      >
        <span>{t('details.openGitHub')}</span>
        <ExternalIcon className="size-[15px]" />
        <span className="sr-only">{t('common.newTab')}</span>
      </a>
    </aside>
  );
}
