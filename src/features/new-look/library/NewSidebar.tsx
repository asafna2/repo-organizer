// D64 (S01): the new look's sidebar: the brand row with its menu (LookMenu.tsx), the search with
// its Ctrl K hint, the library's views, the unsorted queue and the follow-ups, the folders, the
// owners (today's section, in the bridge, each with its letter on a disc, round 25) and the tags,
// in today's order (round 21), and at its foot the sync line with "Sync now" and the Gist backup
// line. It sticks beside the page and scrolls on its own.
import type { ReactElement, Ref } from 'react';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { SearchBox } from '@/features/dashboard-ui/SearchBox';
import type { LibraryRouteState } from '@/features/dashboard-ui/use-library-route';
import { useGistStatus } from '@/features/gist-ui/use-gist-status';
import { OwnersSection } from '@/features/owners/OwnersSection';
import type { RepoView } from '@/features/search/repo-view';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { Icon } from './icons';
import { LookMenu, type LookMenuProps } from './LookMenu';
import { BrandArt } from './BrandArt';
import { FoldersGroup, ScopeGroup, TagsGroup, ViewsGroup } from './sidebar-groups';

export interface NewSidebarProps {
  readonly route: LibraryRouteState;
  readonly views: readonly RepoView[] | null;
  readonly now: number;
  readonly sync: SyncStatusState;
  readonly menu: LookMenuProps;
  readonly searchRef: Ref<HTMLInputElement>;
  /** A new key drops a search report still pending (clearing the filters). */
  readonly searchKey: number;
  readonly onNavigate: (route: string) => void;
  /** Out of reach behind the details, when they are a modal (review G). */
  readonly inert?: boolean;
}

/** An owner's mark in the sidebar: the first letter of the login on a round disc, as on the cards. */
function ownerMark(login: string): ReactElement {
  return (
    <span className="rn-side-avatar" aria-hidden="true">
      {login.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** The Gist backup's line: when it last saved, off, never or failing. */
function GistLine({ now }: { readonly now: number }): ReactElement | null {
  const { t, locale } = useT();
  const { status } = useGistStatus();
  if (status === null) {
    return null;
  }
  const when =
    status.lastSyncedAt === null ? null : formatRelativeTime(status.lastSyncedAt, now, locale);
  // Today's words (GistStatusRow.tsx): "Saved to Gist" and when; never beside a failed sync.
  const key: MessageKey = !status.enabled
    ? 'look.side.gist.off'
    : status.phase === 'running'
      ? 'gistUi.status.running'
      : status.phase === 'error'
        ? 'gistUi.status.failed'
        : when === null
          ? 'gistUi.status.never'
          : 'gistUi.status.synced';
  const text = key === 'gistUi.status.synced' && when !== null ? [t(key), when].join(' ') : t(key);
  return (
    <p className="rn-gist">
      <Icon name="cloud" size={17} />
      <span>{text}</span>
    </p>
  );
}

export function NewSidebar(props: NewSidebarProps): ReactElement {
  const { route, views, now } = props;
  const { t } = useT();
  const { query, setQuery } = route;
  return (
    <aside aria-label={t('sidebar.label')} className="rn-side" inert={props.inert}>
      <div className="rn-brand">
        <span className="rn-mark">
          <BrandArt />
        </span>
        <b className="rn-brand-name rn-latin">{t('app.shortName')}</b>
        <LookMenu {...props.menu} />
      </div>
      <SearchBox
        key={props.searchKey}
        variant="new"
        inputRef={props.searchRef}
        value={query.text}
        onChange={(text) => {
          setQuery({ ...query, text }, { replace: true });
        }}
      />
      <div className="rn-side-scroll">
        <ScopeGroup route={route} views={views} />
        <ViewsGroup route={route} views={views} now={now} />
        <FoldersGroup route={route} views={views} />
        <div className="rn-bridge rn-side-bridge">
          <OwnersSection
            views={views}
            current={route.page.kind === 'folder' ? null : query.filters.owner}
            onSelect={route.selectOwner}
            renderMark={ownerMark}
          />
        </div>
        <TagsGroup
          route={route}
          views={views}
          onManage={() => {
            props.onNavigate('/settings');
          }}
        />
      </div>
      <div className="rn-side-foot">
        <SyncStatus now={now} sync={props.sync} variant="new" />
        <GistLine now={now} />
      </div>
    </aside>
  );
}
