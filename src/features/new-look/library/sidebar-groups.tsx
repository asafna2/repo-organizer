// D64 (S01): the groups of the new look's sidebar. The library's views with their counts, the
// unsorted queue and the follow-ups (with how many are overdue, on the accent tint), the most used
// tags as pills with their counts, and the folders as rows, each indented by its depth. Every row
// is a toggle button (aria-pressed), as in today's sidebar. The folders' "+" opens today's form for
// a new folder under the head, themed in the bridge, and today's import of the GitHub Lists follows
// the rows. The small buttons of the heads keep the design's 30px and take a 44px target.
// Counts leave out repositories removed from GitHub, as today.
import { useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import type { FolderNode } from '@/features/folders/folder-tree';
import { ListsImportAction } from '@/features/folders/ListsImportAction';
import { FolderNameForm } from '@/features/folders/FolderNameForm';
import { useNewFolder } from '@/features/folders/NewFolderForm';
import { countUnsorted } from '@/features/folders/unsorted';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { dueCounts } from '@/features/search/due-filter';
import { folderCounts, tagFacets, type TagFacet } from '@/features/search/filters';
import type { RepoView } from '@/features/search/repo-view';
import { tagTone } from '@/features/tags/TagBadge';
import {
  LIBRARY_SCOPES,
  SCOPE_TEXT,
  scopeCounts,
  type LibraryScope,
} from '@/features/dashboard-ui/library-scopes';
import type { LibraryRouteState } from '@/features/dashboard-ui/use-library-route';
import { useT } from '@/shared/i18n/use-t';
import { Icon, type IconName } from './icons';
import { textDirection } from './poster-text';

/** The sidebar shows this many tags until "more" shows them all. */
const TAGS_SHOWN = 3;

const SCOPE_ICONS: Readonly<Record<LibraryScope, IconName>> = {
  all: 'stack',
  starred: 'star',
  saved: 'bookmark',
  mine: 'person',
  forks: 'fork',
  private: 'lock',
};

const COUNT = new Intl.NumberFormat('en');

function NavRow(props: {
  readonly icon: IconName;
  readonly label: string;
  readonly count: number | null;
  readonly pressed: boolean;
  readonly onPress: () => void;
  readonly depth?: number;
  readonly mark?: ReactNode;
}): ReactElement {
  const depth = props.depth ?? 1;
  return (
    <button
      type="button"
      aria-pressed={props.pressed}
      onClick={props.onPress}
      className={depth > 1 ? `rn-nav rn-nav-sub rn-depth-${String(Math.min(depth, 4))}` : 'rn-nav'}
    >
      {depth > 1 ? null : <Icon name={props.icon} />}
      <bdi className="rn-nav-label" dir={textDirection(props.label)}>
        {props.label}
      </bdi>
      {props.mark}
      {props.count === null ? null : (
        <span className="rn-nav-count rn-latin">{COUNT.format(props.count)}</span>
      )}
    </button>
  );
}

function Group(props: {
  readonly title: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly nav?: boolean;
}): ReactElement {
  const headingId = useId();
  const head = (
    <div className="rn-group-head">
      <h2 id={headingId}>{props.title}</h2>
      {props.action}
    </div>
  );
  return props.nav === true ? (
    <nav aria-labelledby={headingId} className="rn-group">
      {head}
      {props.children}
    </nav>
  ) : (
    <section aria-labelledby={headingId} className="rn-group">
      {head}
      {props.children}
    </section>
  );
}

export interface GroupProps {
  readonly route: LibraryRouteState;
  readonly views: readonly RepoView[] | null;
}

function useActive(views: readonly RepoView[] | null): readonly RepoView[] {
  return useMemo(() => (views ?? []).filter((view) => view.status !== 'gone'), [views]);
}

export function ScopeGroup({ route, views }: GroupProps): ReactElement {
  const { t } = useT();
  const counts = useMemo(() => scopeCounts(views ?? []), [views]);
  return (
    <Group title={t('nav.library')} nav>
      {LIBRARY_SCOPES.map((scope) => {
        const label = SCOPE_TEXT[scope].nav;
        return (
          <NavRow
            key={scope}
            icon={SCOPE_ICONS[scope]}
            label={label === undefined ? scope : t(label)}
            count={counts[scope]}
            pressed={route.page.kind !== 'folder' && route.scope === scope}
            onPress={() => {
              route.selectScope(scope);
            }}
          />
        );
      })}
    </Group>
  );
}

export function ViewsGroup({ route, views, now }: GroupProps & { readonly now: number }) {
  const { t } = useT();
  const { ready, failed } = useFolderInfo();
  const { timeZone } = useFollowUpServices();
  const active = useActive(views);
  const unsorted = useMemo(() => countUnsorted(active), [active]);
  const due = useMemo(() => dueCounts(views ?? [], { now, timeZone }), [views, now, timeZone]);
  return (
    <Group title={t('folders.views')} nav>
      <NavRow
        icon="inbox"
        label={t('nav.unsorted')}
        count={ready && !failed ? unsorted : null}
        pressed={route.page.kind !== 'folder' && route.query.filters.unsorted}
        onPress={route.showUnsorted}
      />
      <NavRow
        icon="clock"
        label={t('nav.due')}
        count={due.scheduled}
        pressed={route.page.kind === 'due'}
        onPress={route.showDue}
        mark={
          due.overdue > 0 ? (
            <span className="rn-late">{t('nav.due.overdue', { count: due.overdue })}</span>
          ) : null
        }
      />
    </Group>
  );
}

/** A tag of the sidebar: its 30px pill in a 44px toggle button. */
function TagButton(props: {
  readonly facet: TagFacet;
  readonly pressed: boolean;
  readonly onPress: () => void;
}): ReactElement {
  const { tag, count } = props.facet;
  return (
    <button
      type="button"
      aria-pressed={props.pressed}
      onClick={props.onPress}
      className="rn-tag-button"
    >
      <span className={`rn-tag rn-tone-${tagTone(tag)}`}>
        <bdi className="rn-truncate">{tag.name}</bdi>
        <span className="rn-tag-count rn-latin">{COUNT.format(count)}</span>
      </span>
    </button>
  );
}

/** The end of the tags: "N more" or "Fewer", and "Clear" while tags are chosen. */
function TagListEnd(props: {
  readonly hidden: number;
  readonly all: boolean;
  readonly onToggle: () => void;
  readonly onClear: (() => void) | null;
}): ReactElement {
  const { t } = useT();
  return (
    <>
      {props.hidden > 0 ? (
        <button
          type="button"
          aria-expanded={props.all}
          onClick={props.onToggle}
          className="rn-tag-button"
        >
          <span className="rn-tag rn-tag-more">
            {props.all ? t('look.side.tagsLess') : t('look.side.tagsMore', { count: props.hidden })}
          </span>
        </button>
      ) : null}
      {props.onClear === null ? null : (
        <button type="button" onClick={props.onClear} className="rn-tag-button">
          <span className="rn-tag rn-tag-more">{t('tags.sidebar.clear')}</span>
        </button>
      )}
    </>
  );
}

export function TagsGroup(props: GroupProps & { readonly onManage: () => void }) {
  const { route, views } = props;
  const { t } = useT();
  const [all, setAll] = useState(false);
  const active = useActive(views);
  const facets = useMemo(() => tagFacets(active), [active]);
  const current = route.page.kind === 'library' ? route.query.filters.tags : [];
  const shown = all ? facets : facets.slice(0, TAGS_SHOWN);
  const manage = (
    <button type="button" className="rn-head-button" onClick={props.onManage}>
      <Icon name="sliders" size={16} />
      <span className="sr-only">{t('look.side.tagsManage')}</span>
    </button>
  );
  return (
    <Group title={t('tags.sidebar.title')} action={manage}>
      {facets.length === 0 ? <p className="rn-side-note">{t('tags.sidebar.empty')}</p> : null}
      <div className="rn-tag-list">
        {shown.map((facet) => (
          <TagButton
            key={facet.tag.id}
            facet={facet}
            pressed={current.length === 1 && current[0] === facet.tag.id}
            onPress={() => {
              route.selectTag(facet.tag.id);
            }}
          />
        ))}
        <TagListEnd
          hidden={Math.max(0, facets.length - TAGS_SHOWN)}
          all={all}
          onToggle={() => {
            setAll((was) => !was);
          }}
          onClear={current.length > 0 ? route.clearTags : null}
        />
      </div>
    </Group>
  );
}

function flatten(nodes: readonly FolderNode[]): readonly FolderNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

/** The folders' "+": today's form for a top-level folder (NewFolderForm.tsx), opened from the head. */
function useNewFolderAction() {
  const { t } = useT();
  const opener = useRef<HTMLButtonElement>(null);
  const label = t('folders.new');
  const form = useNewFolder({ parentId: null, label }, opener);
  const button = (
    <button
      ref={opener}
      type="button"
      aria-expanded={form.open}
      onClick={() => {
        form.setOpen(!form.open);
      }}
      className="rn-head-button"
    >
      <Icon name="plus" size={16} />
      <span className="sr-only">{label}</span>
    </button>
  );
  const body = (
    <>
      {form.open ? (
        <div className="rn-bridge rn-side-bridge">
          <FolderNameForm
            label={label}
            fieldLabel={t('folders.new.name')}
            submitLabel={t('folders.new.create')}
            value={form.name}
            onChange={form.setName}
            error={form.errorText}
            onSubmit={form.submit}
            onCancel={form.close}
          />
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {form.announcement}
      </p>
    </>
  );
  return { button, body };
}

export function FoldersGroup({ route, views }: GroupProps): ReactElement {
  const { t } = useT();
  const { tree } = useFolderInfo();
  const active = useActive(views);
  const counts = useMemo(() => folderCounts(active), [active]);
  const rows = useMemo(() => flatten(tree.roots), [tree]);
  const currentId = route.page.kind === 'folder' ? route.page.id : null;
  const create = useNewFolderAction();
  return (
    <Group title={t('folders.tree')} action={create.button}>
      {create.body}
      {rows.length === 0 ? <p className="rn-side-note">{t('folders.none')}</p> : null}
      {rows.map((node) => (
        <NavRow
          key={node.folder.id}
          icon="folder"
          label={node.folder.name}
          count={counts.get(node.folder.id) ?? 0}
          depth={node.depth}
          pressed={currentId === node.folder.id}
          onPress={() => {
            route.openFolder(node.folder.id);
          }}
        />
      ))}
      <div className="rn-bridge rn-side-bridge rn-side-import">
        <ListsImportAction variant="new" />
      </div>
    </Group>
  );
}
