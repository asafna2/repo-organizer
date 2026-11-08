import { useId, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { IndexCard } from '@/shared/ui/IndexCard';
import { TagSticker } from '@/shared/ui/TagSticker';
import { DEMO_REPOS, type DemoRepo } from './demo-repos';

interface RepoProps {
  readonly repo: DemoRepo;
}

function ClockIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      strokeWidth={2.2}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className="size-3.5 flex-none fill-none stroke-current"
    >
      <circle cx="12" cy="12.5" r="8" />
      <path d="M12 8.5v4l2.8 1.8" />
    </svg>
  );
}

function DemoStrip({ repo }: RepoProps): ReactElement {
  const { t } = useT();
  if (repo.folder === undefined) {
    return <span className="truncate text-ink2">{t('demo.noFolder')}</span>;
  }
  return (
    <span className="flex min-w-0 items-baseline gap-2">
      <span className="flex-none font-mono text-[12.5px] font-bold">{repo.folder.callNumber}</span>
      <span className="truncate font-medium">{t(repo.folder.name)}</span>
    </span>
  );
}

function DemoFooter({ repo }: RepoProps): ReactElement {
  const { t } = useT();
  return (
    <>
      {repo.dueToday === true ? (
        <span
          data-due="today"
          data-hl="due-today"
          className="inline-flex h-[26px] flex-none items-center gap-1.5 border-[1.5px] border-current px-2 font-bold whitespace-nowrap"
        >
          <ClockIcon />
          {t('demo.due.today')}
        </span>
      ) : null}
      <span className="ms-auto truncate text-ink2">
        {t('demo.starred', { count: repo.starredDaysAgo })}
      </span>
    </>
  );
}

function DemoCard({ repo }: RepoProps): ReactElement {
  const { t } = useT();
  return (
    <IndexCard
      as="li"
      identifierPrefix={`${repo.owner}/`}
      identifier={repo.name}
      selected={repo.selected === true}
      strip={<DemoStrip repo={repo} />}
      footer={<DemoFooter repo={repo} />}
    >
      <p className="line-clamp-2 text-sm text-ink2">{t(repo.description)}</p>
      <ul className="flex flex-wrap gap-1.5">
        {repo.tags.map((tag) => (
          <li key={tag.label}>
            <TagSticker tone={tag.tone}>{t(tag.label)}</TagSticker>
          </li>
        ))}
      </ul>
    </IndexCard>
  );
}

/** T1.11: the Phase 1 demo screen in the Catalog style, until the dashboard UI (T2.15). */
export function DemoScreen(): ReactElement {
  const { t } = useT();
  const titleId = useId();

  return (
    <main className="flex-1 px-7 py-10">
      <h1 className="font-display text-[44px] leading-[1.05]">
        {t('dashboard.placeholder.title')}
      </h1>
      <p className="mt-3 max-w-[60ch] text-ink2">{t('dashboard.placeholder.body')}</p>
      <section aria-labelledby={titleId} className="mt-12">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id={titleId} className="font-display text-[26px] leading-tight">
            {t('demo.title')}
          </h2>
          <span className="bg-inv px-2 font-mono text-lg font-bold text-inv">
            <span aria-hidden="true">{DEMO_REPOS.length}</span>
            <span className="sr-only">{t('repos.count', { count: DEMO_REPOS.length })}</span>
          </span>
        </div>
        <p className="mt-1 text-ink2">{t('demo.subtitle')}</p>
        <ul
          aria-labelledby={titleId}
          className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-[18px]"
        >
          {DEMO_REPOS.map((repo) => (
            <DemoCard key={`${repo.owner}/${repo.name}`} repo={repo} />
          ))}
        </ul>
      </section>
    </main>
  );
}
