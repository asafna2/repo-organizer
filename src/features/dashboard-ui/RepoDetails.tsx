// The details pane of the open repository (Main.dc.html): its source and flags, the name, the
// description in its own direction, the facts, the topics and a link to GitHub. Phase 3 adds its
// sections below: the tags (T3.09), the note (T3.09) and the links (T3.18), each keyed by the
// repository so its draft never leaks into another one. Phase 4 adds the folders and Phase 5 the
// follow-up after them (T5.07). The link URL passed the record schema (http or https only).
// Review H1: the page scrolls the window, so in a wide window the pane is a column whose content
// sticks to the top of the viewport, and in a narrower one it is a drawer over the list instead of
// wrapping below it. Review M3: it takes the focus when a repo opens, and Escape closes it. D63:
// an own fork's details show its original's tags under its own and open the original; an
// original's list the user's own forks of it, open them, and with the setting on say that its
// tags show on the fork too.
import { useEffect, useId, useRef, type ReactElement, type ReactNode } from 'react';
import { RepoFoldersSection } from '@/features/folders/RepoFoldersSection';
import { RepoFollowUpSection } from '@/features/follow-ups/RepoFollowUpSection';
import { ForkSection } from '@/features/forks/ForkSection';
import { OriginalTags, showsOriginalTags } from '@/features/forks/OriginalTags';
import { OwnForksSection } from '@/features/forks/OwnForksSection';
import { LinksSection } from '@/features/links/LinksSection';
import { NoteEditor } from '@/features/notes/NoteEditor';
import { NoteRestore } from '@/features/notes/NoteRestore';
import { StarAction } from '@/features/saved/StarAction';
import { isOwnFork } from '@/features/search/fork-links';
import type { RepoView } from '@/features/search/repo-view';
import { TagPicker } from '@/features/tags/TagPicker';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { CheckIcon, CloseIcon, ExternalIcon } from '@/shared/ui/icons';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { useLibraryServices } from './library-services';
import { RepoFlags, SourceIcons, ownerPrefix } from './repo-parts';

export interface RepoDetailsProps {
  readonly repo: RepoView;
  readonly now: number;
  readonly onClose: () => void;
  /**
   * Try-out 2026-11-12 (D58): the repository was just saved (`new`), or the library had it
   * (`exists`): the details say so first.
   */
  readonly notice?: SavedMark | null;
  /**
   * Code review M2: whether the name takes the focus when a repository opens (yes by default);
   * not when the details open on their own beside a user typing in the sidebar.
   */
  readonly focus?: boolean;
  /** D63: opens another repository's details (an own fork's original, an original's fork). */
  readonly onOpenRepo?: (id: number) => void;
  /** D63: own forks show their original's tags (settings.v1 `forkTags`); off when left out. */
  readonly forkTags?: boolean;
}

/** What the sections of the details need besides the repository (D63). */
type SectionProps = Pick<RepoDetailsProps, 'repo' | 'onOpenRepo' | 'forkTags'>;

// A drawer at the inline end below 1150px (the sidebar, 520px of list and 360px of pane), and a
// column beside the list from there on. Try-out 2026-11-12: a surface of its own (soft, with a
// heavier frame) under a strip in the active state (D50), so an open pane is unmistakable; the
// strip stays in place while the content scrolls.
const PANE =
  'fixed inset-y-0 end-0 z-20 flex w-[420px] max-w-full flex-col border-s-[3px] border-frame ' +
  'bg-soft min-[1150px]:static min-[1150px]:z-auto min-[1150px]:w-auto min-[1150px]:max-w-none ' +
  'min-[1150px]:min-w-0 min-[1150px]:flex-[1_1_360px]';
// As a column, the frame sticks to the top of the window; it is shorter than the window by the
// page footer (--ro-footer-h, the footer's height in theme.css; code review L9), so at the end of
// the page the footer does not push the strip out of view. A pixel more leaves room for the
// fractions of a pixel a layout rounds (the E2E run of 2026-11-12 found the strip 0.2px out).
const FRAME =
  'flex max-h-svh flex-col min-[1150px]:sticky min-[1150px]:top-0 ' +
  'min-[1150px]:max-h-[calc(100svh_-_var(--ro-footer-h)_-_1px)]';
const CONTENT =
  'flex min-h-0 flex-auto flex-col gap-3 overflow-y-auto overscroll-contain p-6 ' +
  'min-[1150px]:overscroll-auto';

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

/**
 * The top of the pane in the active state (D50): what it is, which repository, and its close
 * button. Nothing in it sets a text color of its own: the state gives the highlight's ink.
 */
function ActiveStrip({ repo, onClose }: Pick<RepoDetailsProps, 'repo' | 'onClose'>): ReactElement {
  const { t } = useT();
  return (
    <div
      data-state="active"
      data-hl="active"
      className="flex min-h-11 flex-none items-center gap-2 ps-6 pe-1"
    >
      <span className="flex-none text-[12.5px] font-extrabold tracking-[0.08em]">
        {t('details.strip')}
      </span>
      <bdi dir="ltr" className="min-w-0 flex-auto truncate font-mono text-[13px] rtl:text-end">
        {repo.fullName}
      </bdi>
      <button
        type="button"
        onClick={onClose}
        className="inline-flex size-11 flex-none cursor-pointer items-center justify-center focus-visible:outline-current"
      >
        <CloseIcon />
        <span className="sr-only">{t('details.close')}</span>
      </button>
    </div>
  );
}

/**
 * Try-out 2026-11-12: the first line of the details of a repository that was just saved. Code
 * review L7: the live region is there with the details, empty and hidden without a notice, so a
 * notice that comes to details already open is announced (only its text changes).
 */
export function SavedNotice({
  id,
  notice,
}: {
  readonly id: string;
  readonly notice: SavedMark | null;
}) {
  const { t } = useT();
  return (
    <p
      id={id}
      role="status"
      className={
        notice === null
          ? 'sr-only'
          : 'flex items-center gap-2 border-2 border-frame bg-card px-3 py-2 font-bold'
      }
    >
      {notice === null ? null : <CheckIcon className="size-[18px] flex-none" />}
      {notice === null ? null : (
        <span>{t(notice === 'new' ? 'details.justSaved' : 'details.inLibrary')}</span>
      )}
    </p>
  );
}

/**
 * The name, focused whenever another repo opens, so the pane is announced and in reach (code
 * review M2: unless the opening asks not to). A notice of a save describes it, so it is heard
 * with the name.
 */
function Title({
  repo,
  describedBy,
  focus,
}: {
  readonly repo: RepoView;
  readonly describedBy: string | undefined;
  readonly focus: boolean;
}): ReactElement {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [repo.id, focus]);
  return (
    <h2 ref={ref} tabIndex={-1} aria-describedby={describedBy} className="font-normal">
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
export function UserDataSections({
  repo,
  onOpenRepo,
  forkTags = false,
}: SectionProps): ReactElement {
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
          ownFork={isOwnFork(repo)}
          originalTagsShown={showsOriginalTags(repo)}
        />
        <OriginalTags repo={repo} {...(onOpenRepo === undefined ? {} : { onOpenRepo })} />
        {/* Final code audit LOW-1: only an original that has tags gives them to its fork. */}
        {forkTags && repo.ownForks.length > 0 && repo.tags.length > 0 ? (
          <p className="text-sm text-ink2">{t('tags.onForks')}</p>
        ) : null}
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

/** The repository itself: the name, the description, the facts, the topics and its actions. */
function Summary({
  repo,
  now,
  onOpenRepo,
}: Pick<RepoDetailsProps, 'repo' | 'now' | 'onOpenRepo'>): ReactElement {
  const { t } = useT();
  const open = onOpenRepo === undefined ? {} : { onOpenRepo };
  return (
    <>
      <p dir="auto" className="leading-[1.5] text-ink2">
        {repo.description ?? t('card.noDescription')}
      </p>
      <Facts repo={repo} now={now} />
      <ForkSection key={repo.id} repo={repo} now={now} {...open} />
      <OwnForksSection repo={repo} {...open} />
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
    </>
  );
}

export function RepoDetails(props: RepoDetailsProps): ReactElement {
  const { repo, now, onClose, notice = null, focus = true, onOpenRepo, forkTags } = props;
  const sections = {
    repo,
    ...(onOpenRepo === undefined ? {} : { onOpenRepo }),
    ...(forkTags === undefined ? {} : { forkTags }),
  };
  const { t } = useT();
  const noticeId = useId();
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
      <div className={FRAME}>
        <ActiveStrip repo={repo} onClose={onClose} />
        <div className={CONTENT}>
          <SavedNotice id={noticeId} notice={notice} />
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceIcons repo={repo} />
            <RepoFlags repo={repo} />
          </div>
          <Title {...{ repo, focus }} describedBy={noticeId} />
          <Summary {...sections} now={now} />
          <UserDataSections {...sections} />
          <div className={SECTION}>
            <RepoFoldersSection key={repo.id} repo={repo} />
          </div>
          <div className={SECTION}>
            <RepoFollowUpSection key={repo.id} repo={repo} now={now} />
          </div>
        </div>
      </div>
    </aside>
  );
}
