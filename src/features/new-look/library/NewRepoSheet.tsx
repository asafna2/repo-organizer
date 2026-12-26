// D64 (S03): the details of the open repository as the new look's sheet at the end edge of the
// page: its cover with what it is (starred, saved, yours, your fork, has your fork) and the close
// button, then its name, description, facts, topics, "Open on GitHub" and "Copy the address".
// Every section of today's details follows in the bridge, unchanged: your fork and your forks,
// the tags (an own fork's original's ones dashed, "Edit in the original"), the note, the links,
// the folders, the follow-up and the star. Like today's details it takes the focus on its name
// when a repository opens (unless the opening asks not to), says first when it was just saved,
// and Escape closes it; closing gives the focus back to the grid (use-open-repo.ts). S5: a card's
// "Edit the tags" opens it on the tag field (`tagsKey`), or on its name when there is none.
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { RepoFoldersSection } from '@/features/folders/RepoFoldersSection';
import { RepoFollowUpSection } from '@/features/follow-ups/RepoFollowUpSection';
import { ForkSection } from '@/features/forks/ForkSection';
import { OwnForksSection } from '@/features/forks/OwnForksSection';
import { StarAction } from '@/features/saved/StarAction';
import { isOwnFork } from '@/features/search/fork-links';
import type { RepoView } from '@/features/search/repo-view';
import { SavedNotice, UserDataSections } from '@/features/dashboard-ui/RepoDetails';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { Cover } from '../covers/Cover';
import { Icon, type IconName } from './icons';
import { languageColor, textDirection } from './poster-text';

export interface NewRepoSheetProps {
  readonly repo: RepoView;
  readonly now: number;
  readonly onClose: () => void;
  readonly notice?: SavedMark | null;
  readonly focus?: boolean;
  readonly onOpenRepo?: (id: number) => void;
  readonly forkTags?: boolean;
  /** S5: a new number for each opening on the tag field, else null. */
  readonly tagsKey?: number | null;
}

/** Puts the focus on the tag field for each new `tagsKey`, else on the sheet's name. */
function useTagsFocus(sheet: RefObject<HTMLElement | null>, tagsKey: number | null): void {
  useEffect(() => {
    if (tagsKey === null) {
      return;
    }
    const field = sheet.current?.querySelector<HTMLElement>(
      '.rn-sheet-body input[role="combobox"]',
    );
    (field ?? sheet.current?.querySelector<HTMLElement>('.rn-sheet-title'))?.focus();
  }, [sheet, tagsKey]);
}

function Chip({ icon, children }: { readonly icon: IconName; readonly children: ReactNode }) {
  return (
    <span className="rn-glass">
      <Icon name={icon} size={14} />
      {children}
    </span>
  );
}

function SourceChips({ repo }: { readonly repo: RepoView }): ReactElement {
  const { t } = useT();
  const own = isOwnFork(repo);
  return (
    <>
      {repo.sources.starred ? <Chip icon="star">{t('nav.starred')}</Chip> : null}
      {repo.sources.saved ? <Chip icon="bookmark">{t('nav.saved')}</Chip> : null}
      {repo.sources.owned && !own ? <Chip icon="person">{t('nav.mine')}</Chip> : null}
      {own ? <Chip icon="fork">{t('card.ownFork')}</Chip> : null}
      {repo.ownForks.length > 0 ? <Chip icon="fork">{t('card.hasFork')}</Chip> : null}
    </>
  );
}

/** Between the owner and the name, read but not shown: the heading reads as `owner/name`. */
const SLASH = '/';

/** The name, focused whenever another repository opens (today's Title, RepoDetails.tsx). */
function SheetTitle(props: {
  readonly repo: RepoView;
  readonly describedBy: string;
  readonly focus: boolean;
}): ReactElement {
  const { repo, focus } = props;
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [repo.id, focus]);
  return (
    <h2
      ref={ref}
      tabIndex={-1}
      lang="en"
      aria-describedby={props.describedBy}
      className="rn-sheet-title"
    >
      <bdi className="rn-sheet-owner" dir="ltr">
        {repo.ownerLogin}
      </bdi>
      <span className="sr-only">{SLASH}</span>
      <span className="rn-sheet-name" dir="ltr">
        {repo.name}
      </span>
    </h2>
  );
}

function Facts({ repo, now }: { readonly repo: RepoView; readonly now: number }): ReactElement {
  const { t, locale } = useT();
  const when = (iso: string | null) =>
    (iso === null ? null : formatRelativeTime(iso, now, locale)) ?? t('common.none');
  return (
    <dl className="rn-facts">
      <div>
        <dt>{t('details.language')}</dt>
        <dd>
          {repo.language === null ? (
            t('common.none')
          ) : (
            <span className="rn-lang">
              <span className="rn-lang-ring" style={{ color: languageColor(repo.language) }} />
              <bdi>{repo.language}</bdi>
            </span>
          )}
        </dd>
      </div>
      <div>
        <dt>{t('details.stars')}</dt>
        <dd className="rn-latin">{repo.stargazersCount.toLocaleString('en')}</dd>
      </div>
      <div>
        <dt>{t('details.starred')}</dt>
        <dd>{when(repo.starredAt)}</dd>
      </div>
      <div>
        <dt>{t('details.pushed')}</dt>
        <dd>{when(repo.pushedAt)}</dd>
      </div>
    </dl>
  );
}

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Copies the repository's address; the button says so for a moment. When the browser refuses, the
 * status shows and says so until the next press, as the card's menu does (review P).
 */
function CopyLink({ href }: { readonly href: string }): ReactElement {
  const { t } = useT();
  const [state, setState] = useState<CopyState>('idle');
  useEffect(() => {
    if (state !== 'copied') {
      return undefined;
    }
    const timer = setTimeout(() => {
      setState('idle');
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);
  const words: Readonly<Record<CopyState, string>> = {
    idle: '',
    copied: t('look.sheet.copied'),
    failed: t('look.card.copyFailed'),
  };
  return (
    <>
      <button
        type="button"
        className="rn-ib"
        onClick={() => {
          setState('idle');
          // A page with no clipboard throws at once: the same refusal.
          void Promise.resolve()
            .then(() => navigator.clipboard.writeText(href))
            .then(
              () => {
                setState('copied');
              },
              () => {
                setState('failed');
              },
            );
        }}
      >
        <Icon name={state === 'copied' ? 'check' : 'link'} />
        <span className="sr-only">{t('look.sheet.copy')}</span>
      </button>
      <span role="status" className={state === 'failed' ? 'rn-said rn-sheet-said' : 'sr-only'}>
        {words[state]}
      </span>
    </>
  );
}

function Head({ repo, now }: { readonly repo: RepoView; readonly now: number }): ReactElement {
  const { t } = useT();
  const description = repo.description ?? t('card.noDescription');
  return (
    <>
      <p className="rn-sheet-desc" dir={textDirection(description)}>
        {description}
      </p>
      <Facts repo={repo} now={now} />
      {repo.topics.length === 0 ? null : (
        <div className="rn-topics">
          <h3 className="rn-topics-head">{t('look.sheet.topics')}</h3>
          <ul>
            {repo.topics.map((topic) => (
              <li key={topic} lang="en" dir="ltr">
                {topic}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="rn-sheet-actions">
        <a
          href={repo.htmlUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rn-button rn-button-ink"
        >
          <Icon name="external" size={17} />
          <span>{t('details.openGitHub')}</span>
          <span className="sr-only">{t('common.newTab')}</span>
        </a>
        {/* Review AC: each repository starts with no copy said (the original, a fork). */}
        <CopyLink key={repo.id} href={repo.htmlUrl} />
      </div>
    </>
  );
}

/** Today's sections of the details, unchanged, in the bridge. */
function Sections(props: NewRepoSheetProps): ReactElement {
  const { repo, now, onOpenRepo, forkTags } = props;
  const open = onOpenRepo === undefined ? {} : { onOpenRepo };
  return (
    <div className="rn-sheet-body rn-bridge">
      <ForkSection key={`fork-${String(repo.id)}`} repo={repo} now={now} {...open} />
      <OwnForksSection repo={repo} {...open} />
      <UserDataSections repo={repo} {...open} {...(forkTags === undefined ? {} : { forkTags })} />
      <RepoFoldersSection key={`folders-${String(repo.id)}`} repo={repo} />
      <RepoFollowUpSection key={`due-${String(repo.id)}`} repo={repo} now={now} />
      <StarAction key={`star-${String(repo.id)}`} repo={repo} />
    </div>
  );
}

export function NewRepoSheet(props: NewRepoSheetProps): ReactElement {
  const { repo, now, onClose, notice = null, focus = true } = props;
  const { t } = useT();
  const noticeId = useId();
  const own = isOwnFork(repo);
  const sheet = useRef<HTMLElement>(null);
  useTagsFocus(sheet, props.tagsKey ?? null);
  return (
    <aside
      ref={sheet}
      aria-label={t('details.label')}
      className="rn-sheet"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {/* The close button stays in its corner while the rest of the sheet scrolls. */}
      <button type="button" onClick={onClose} className="rn-glass-button rn-sheet-close">
        <Icon name="x" />
        <span className="sr-only">{t('details.close')}</span>
      </button>
      <div className="rn-sheet-scroll">
        <div className="rn-sheet-cover">
          <Cover
            fullName={own ? (repo.forkStatus?.parentFullName ?? repo.fullName) : repo.fullName}
            variant="sheet"
            mirror={own}
          />
          <div className="rn-sheet-top">
            <SourceChips repo={repo} />
          </div>
        </div>
        <div className="rn-sheet-head">
          <SavedNotice id={noticeId} notice={notice} />
          <SheetTitle repo={repo} focus={focus} describedBy={noticeId} />
          <Head repo={repo} now={now} />
        </div>
        <Sections {...props} />
      </div>
    </aside>
  );
}
