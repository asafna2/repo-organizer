// The details pane of the open repository (Main.dc.html): its source and flags, the name, the
// description in its own direction, the facts, the topics and a link to GitHub. Phase 3 adds its
// sections below: the tags (T3.09), the note (T3.09) and the links (T3.18), each keyed by the
// repository so its draft never leaks into another one. Phase 4 adds the folders and Phase 5 the
// follow-up after them (T5.07). The link URL passed the record schema (http or https only).
// Review H1: the page scrolls the window, so in a wide window the pane is a column whose content
// sticks to the top of the viewport, and in a narrower one it is a drawer over the list instead of
// wrapping below it. Review M3: it takes the focus when a repo opens, and Escape closes it.
import { useEffect, useId, useRef, type ReactElement, type ReactNode } from 'react';
import { RepoFoldersSection } from '@/features/folders/RepoFoldersSection';
import { RepoFollowUpSection } from '@/features/follow-ups/RepoFollowUpSection';
import { ForkSection } from '@/features/forks/ForkSection';
import { LinksSection } from '@/features/links/LinksSection';
import { NoteEditor } from '@/features/notes/NoteEditor';
import { NoteRestore } from '@/features/notes/NoteRestore';
import { StarAction } from '@/features/saved/StarAction';
import type { RepoView } from '@/features/search/repo-view';
import { TagPicker } from '@/features/tags/TagPicker';
import { useT } from '@/shared/i18n/use-t';
import { CloseIcon, ExternalIcon } from '@/shared/ui/icons';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { useLibraryServices } from './library-services';
import { RepoFlags, SourceIcons, ownerPrefix } from './repo-parts';

export interface RepoDetailsProps {
  readonly repo: RepoView;
  readonly now: number;
  readonly onClose: () => void;
}

// A drawer at the inline end below 1150px (the sidebar, 520px of list and 360px of pane), and a
// column beside the list from there on.
const PANE =
  'fixed inset-y-0 end-0 z-20 flex w-[420px] max-w-full flex-col border-s-2 border-frame bg-bg ' +
  'min-[1150px]:static min-[1150px]:z-auto min-[1150px]:w-auto min-[1150px]:max-w-none ' +
  'min-[1150px]:min-w-0 min-[1150px]:flex-[1_1_360px]';
const CONTENT =
  'flex max-h-svh flex-col gap-3 overflow-y-auto overscroll-contain p-6 ' +
  'min-[1150px]:sticky min-[1150px]:top-0 min-[1150px]:overscroll-auto';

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

/** The name, focused whenever another repo opens, so the pane is announced and in reach. */
function Title({ repo }: { readonly repo: RepoView }): ReactElement {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [repo.id]);
  return (
    <h2 ref={ref} tabIndex={-1} className="font-normal">
      <bdi dir="ltr" className="block font-mono [overflow-wrap:anywhere] rtl:text-end">
        <span className="block text-sm text-ink2">{ownerPrefix(repo)}</span>
        <span className="block text-[22px] font-bold">{repo.name}</span>
      </bdi>
    </h2>
  );
}

function GitHubLink({ href }: { readonly href: string }): ReactElement {
  const { t } = useT();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-2 self-start bg-inv px-4 font-bold text-inv"
    >
      <span>{t('details.openGitHub')}</span>
      <ExternalIcon className="size-[15px]" />
      <span className="sr-only">{t('common.newTab')}</span>
    </a>
  );
}

const SECTION = 'flex flex-col gap-1.5 border-t border-line pt-5';

/** The tags, the note and the links of the repository (Phase 3). */
function UserDataSections({ repo }: { readonly repo: RepoView }): ReactElement {
  const { t } = useT();
  const tagsHeading = useId();
  const { stores, vocabulary } = useLibraryServices();
  return (
    <>
      <section aria-labelledby={tagsHeading} className={SECTION}>
        <h3 id={tagsHeading} className="font-display text-[19px] font-normal">
          {t('details.tags')}
        </h3>
        <TagPicker
          key={repo.id}
          repoId={repo.id}
          current={repo.tags}
          vocabulary={vocabulary}
          tagStore={stores.tags}
          repoTagStore={stores.repoTags}
        />
      </section>
      <div className={SECTION}>
        <NoteEditor key={repo.id} repoId={repo.id} store={stores.notes} />
        {/* Security review M3: the note from before edits on github.com, with its restore. */}
        <NoteRestore key={`restore-${String(repo.id)}`} repoId={repo.id} db={stores.db} />
      </div>
      <div className={SECTION}>
        <LinksSection key={repo.id} repoId={repo.id} store={stores.links} />
      </div>
    </>
  );
}

export function RepoDetails({ repo, now, onClose }: RepoDetailsProps): ReactElement {
  const { t } = useT();
  return (
    <aside
      aria-label={t('details.label')}
      className={PANE}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className={CONTENT}>
        <TopBar repo={repo} onClose={onClose} />
        <Title repo={repo} />
        <p dir="auto" className="leading-[1.5] text-ink2">
          {repo.description ?? t('card.noDescription')}
        </p>
        <Facts repo={repo} now={now} />
        <ForkSection key={repo.id} repo={repo} now={now} />
        {repo.topics.length === 0 ? null : (
          <p className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-[12.5px] text-ink2">
            <span className="sr-only">{t('details.topics')}</span>
            {repo.topics.map((topic) => (
              <bdi key={topic}>{topic}</bdi>
            ))}
          </p>
        )}
        <StarAction key={repo.id} repo={repo} />
        <GitHubLink href={repo.htmlUrl} />
        <UserDataSections repo={repo} />
        <div className={SECTION}>
          <RepoFoldersSection key={repo.id} repo={repo} />
        </div>
        <div className={SECTION}>
          <RepoFollowUpSection key={repo.id} repo={repo} now={now} />
        </div>
      </div>
    </aside>
  );
}
