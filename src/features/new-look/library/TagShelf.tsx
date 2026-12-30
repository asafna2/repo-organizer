// Round 26 (S17): the tags at the top of the library. The user searches and filters by tag
// (2026-12-26), so every tag sits in a shelf under the head and over the tool bar, most used
// first (tagFacets), each with its colour, its name and how many repositories have it. None hide
// behind "more", and the sidebar no longer holds them. A press shows the tag's repositories, as
// the sidebar's tag did: a tag is a view of its own (use-library-route.ts), so a press in a
// folder or an owner's view shows the tag across the library. A press on the chosen tag, or
// "Clear the tag filter", shows the library again. The tags take one stop of the Tab key and the
// arrows move between them (a toolbar). Round 27: from 25 tags the head holds a field that
// narrows the shelf as one types (TagFind.tsx); Enter picks the first tag left, and Escape or the
// field's x shows them all again, as a pick does. Beside the details a long shelf keeps four rows
// and a half and scrolls. Counts leave out repositories removed from GitHub, as today.
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import type { LibraryRouteState } from '@/features/dashboard-ui/use-library-route';
import { tagFacets, type TagFacet } from '@/features/search/filters';
import type { RepoView } from '@/features/search/repo-view';
import { tagTone } from '@/features/tags/TagBadge';
import { TagImportButton, TagImportPanel } from '@/features/tag-share/TagImport';
import { useTagImport, type TagImporter } from '@/features/tag-share/use-tag-import';
import { normalizeTagName } from '@/features/tags/tag-normalize';
import { useT } from '@/shared/i18n/use-t';
import { COUNT, useActiveViews } from './active-views';
import { Icon } from './icons';
import { textDirection } from './poster-text';
import { FindField } from './TagFind';

/** From this many tags the shelf's head holds the field that narrows them. */
export const TAG_FIND_FROM = 25;

/** What a press of the shelf leaves the focus on once the page is drawn again. */
export type ShelfFocus = { readonly tag: string } | 'find';

export interface TagShelfProps {
  readonly route: LibraryRouteState;
  readonly views: readonly RepoView[] | null;
  /** "Manage the tags": the settings at their tags, where tags are renamed, coloured and deleted. */
  readonly onManage: () => void;
  /** The details are open beside the grid: a long shelf keeps a few rows and scrolls. */
  readonly compact: boolean;
  /** Outlives the shelf, which a press in a folder draws anew (NewLibraryScreen.tsx). */
  readonly focusRef: RefObject<ShelfFocus | null>;
}

function chipOf(root: HTMLElement | null, id: string): HTMLElement | undefined {
  const chips = Array.from(root?.querySelectorAll<HTMLElement>('[data-tag]') ?? []);
  return chips.find((chip) => chip.getAttribute('data-tag') === id);
}

function focusLost(): boolean {
  return document.activeElement === null || document.activeElement === document.body;
}

/** A tag of the shelf: a toggle button, pressed while the tag alone filters the library. */
function ShelfTag(props: {
  readonly facet: TagFacet;
  readonly pressed: boolean;
  /** The tag in the Tab order (a roving tabindex). */
  readonly stop: boolean;
  readonly onPress: () => void;
  readonly onFocus: () => void;
}): ReactElement {
  const { tag, count } = props.facet;
  return (
    <button
      type="button"
      aria-pressed={props.pressed}
      tabIndex={props.stop ? 0 : -1}
      data-tag={tag.id}
      onClick={props.onPress}
      onFocus={props.onFocus}
      className={`rn-shelf-tag rn-tone-${tagTone(tag)}`}
    >
      <bdi className="rn-truncate" dir={textDirection(tag.name)}>
        {tag.name}
      </bdi>{' '}
      <span className="rn-shelf-count rn-latin">{COUNT.format(count)}</span>
    </button>
  );
}

/** The shelf's state: every tag, the ones the field leaves, the chosen one, and the presses. */
function useShelf(props: TagShelfProps) {
  const { route, focusRef } = props;
  const [text, setText] = useState('');
  const active = useActiveViews(props.views);
  const facets = useMemo(() => tagFacets(active), [active]);
  const current = route.page.kind === 'library' ? route.query.filters.tags : [];
  const chosen = current.length === 1 ? current[0] : undefined;
  const finding = facets.length >= TAG_FIND_FROM;
  const needle = finding ? normalizeTagName(text) : '';
  const shown =
    needle === '' ? facets : facets.filter((facet) => facet.tag.normalized.includes(needle));
  const press = (id: string): void => {
    setText('');
    focusRef.current = { tag: id };
    if (id === chosen) {
      route.clearTags();
    } else {
      route.selectTag(id);
    }
  };
  // Enter picks the first tag left; it never ends the filter of a tag already chosen (review 1).
  const pick = (): void => {
    const first = shown[0];
    if (needle === '' || first === undefined) {
      return;
    }
    setText('');
    if (first.tag.id !== chosen) {
      focusRef.current = 'find';
      route.selectTag(first.tag.id);
    }
  };
  const filtering = current.length > 0;
  return { text, setText, facets, shown, chosen, filtering, finding, needle, press, pick };
}

type Shelf = ReturnType<typeof useShelf>;

/**
 * Review 2: a press in a folder draws the library's column anew, which drops the focus. The new
 * shelf puts it back on what was pressed, if nothing else took it. On a route the same shelf
 * lives on, the press kept the focus; but a tag pressed in a narrowed shelf moves as every tag
 * shows again, so it is scrolled back into sight, in a capped shelf too.
 */
function useFocusKept(section: RefObject<HTMLElement | null>, props: TagShelfProps): void {
  const { focusRef, route } = props;
  const mounted = useRef(false);
  useEffect(() => {
    const target = focusRef.current;
    focusRef.current = null;
    const first = !mounted.current;
    mounted.current = true;
    if (target === null) {
      return;
    }
    const root = section.current;
    const element = target === 'find' ? root?.querySelector('input') : chipOf(root, target.tag);
    if (first && focusLost()) {
      element?.focus();
    } else if (!first && target !== 'find') {
      element?.scrollIntoView({ block: 'nearest' });
    }
  }, [section, focusRef, route.page, route.query]);
}

/** The tag in the Tab order: the last one focused while shown, else the chosen, else the first. */
function useRovingStop(shown: readonly TagFacet[], chosen: string | undefined) {
  const [focused, setFocused] = useState<string | null>(null);
  const ids = shown.map((facet) => facet.tag.id);
  const stop = [focused, chosen].find((id) => id != null && ids.includes(id)) ?? ids[0];
  return { stop, ids, setFocused };
}

/** The tag an arrow, Home or End moves the focus to; none for a modified key (Alt+arrow is Back). */
function movedTo(event: KeyboardEvent, ids: readonly string[], rtl: boolean): string | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return undefined;
  }
  const from = event.target instanceof HTMLElement ? event.target.getAttribute('data-tag') : null;
  const index = from === null ? -1 : ids.indexOf(from);
  const next = index < 0 ? null : nextStop(event.key, index, ids.length, rtl);
  return next === null ? undefined : ids[next];
}

/** Where the focus goes as the clear leaves: the chosen tag, else the first, the field, "Manage". */
function afterClear(root: HTMLElement | null, ids: readonly (string | undefined)[]) {
  const chip = ids
    .map((id) => (id === undefined ? undefined : chipOf(root, id)))
    .find((each) => each !== undefined);
  return (
    chip ??
    root?.querySelector<HTMLElement>('input:not([type="file"]), [data-shelf="manage"]') ??
    null
  );
}

/** The arrows go along the line (leftwards in Hebrew), Home and End to the first and the last. */
export function nextStop(key: string, index: number, count: number, rtl: boolean): number | null {
  if (key === 'Home' || key === 'End') {
    return key === 'Home' ? 0 : count - 1;
  }
  const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  return step === 0 ? null : Math.min(count - 1, Math.max(0, index + (rtl ? -step : step)));
}

/**
 * The head: the name and the count, the field of a long shelf, the clear, "Import a tag" (D66) and
 * "Manage the tags".
 */
function ShelfHead(props: {
  readonly shelf: Shelf;
  readonly titleId: string;
  readonly onClear: () => void;
  readonly onManage: () => void;
  readonly importer: TagImporter;
}): ReactElement {
  const { t } = useT();
  const { shelf } = props;
  const count = { count: shelf.shown.length, total: shelf.facets.length };
  return (
    <div className="rn-shelf-head">
      <div className="rn-shelf-title">
        <h2 id={props.titleId}>{t('tags.sidebar.title')}</h2>
        {shelf.facets.length === 0 ? null : shelf.needle === '' ? (
          <span className="rn-shelf-total rn-latin">{COUNT.format(shelf.facets.length)}</span>
        ) : (
          <span className="rn-shelf-total">{t('look.shelf.found', count)}</span>
        )}
      </div>
      {shelf.finding ? (
        <FindField value={shelf.text} onChange={shelf.setText} onPick={shelf.pick} />
      ) : null}
      {shelf.filtering ? (
        <button type="button" className="rn-chip rn-chip-ghost" onClick={props.onClear}>
          <Icon name="x" size={16} />
          {t('tags.sidebar.clear')}
        </button>
      ) : null}
      <TagImportButton
        importer={props.importer}
        className="rn-chip rn-chip-ghost"
        icon={<Icon name="upload" size={16} />}
      />
      <button
        type="button"
        data-shelf="manage"
        className="rn-chip rn-chip-ghost"
        onClick={props.onManage}
      >
        <Icon name="sliders" size={16} />
        {t('look.shelf.manage')}
      </button>
    </div>
  );
}

/** The tags the field leaves, or why there are none to show (none yet, or none by that name). */
function ShelfTags(props: { readonly shelf: Shelf; readonly known: boolean }): ReactElement {
  const { t, dir } = useT();
  const { shelf } = props;
  const bar = useRef<HTMLDivElement>(null);
  const roving = useRovingStop(shelf.shown, shelf.chosen);
  if (shelf.shown.length === 0) {
    const none = shelf.facets.length > 0 ? t('look.shelf.none') : t('tags.sidebar.empty');
    return <>{props.known ? <p className="rn-shelf-note">{none}</p> : null}</>;
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const id = movedTo(event, roving.ids, dir === 'rtl');
    if (id !== undefined) {
      event.preventDefault();
      chipOf(bar.current, id)?.focus();
    }
  };
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label={t('look.shelf.group')}
      onKeyDown={onKeyDown}
      className="rn-shelf-list"
    >
      {shelf.shown.map((facet) => (
        <ShelfTag
          key={facet.tag.id}
          facet={facet}
          pressed={facet.tag.id === shelf.chosen}
          stop={facet.tag.id === roving.stop}
          onPress={() => {
            shelf.press(facet.tag.id);
          }}
          onFocus={() => {
            roving.setFocused(facet.tag.id);
          }}
        />
      ))}
    </div>
  );
}

export function TagShelf(props: TagShelfProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const section = useRef<HTMLElement>(null);
  const shelf = useShelf(props);
  const importer = useTagImport(props.route.selectTag);
  useFocusKept(section, props);
  // The clear goes with the filter, so the focus moves first: to the tag that was chosen.
  const clear = (): void => {
    afterClear(section.current, [shelf.chosen, shelf.shown[0]?.tag.id])?.focus();
    props.route.clearTags();
  };
  const left = { count: shelf.shown.length, total: shelf.facets.length };
  return (
    <section
      ref={section}
      aria-labelledby={titleId}
      className={props.compact && shelf.finding ? 'rn-shelf rn-shelf-capped' : 'rn-shelf'}
    >
      <ShelfHead {...{ shelf, titleId, importer }} onClear={clear} onManage={props.onManage} />
      <div className="rn-bridge rn-shelf-import">
        <TagImportPanel importer={importer} />
      </div>
      <ShelfTags shelf={shelf} known={props.views !== null} />
      <p role="status" className="sr-only">
        {shelf.needle === '' ? '' : t('look.shelf.matches', left)}
      </p>
    </section>
  );
}
